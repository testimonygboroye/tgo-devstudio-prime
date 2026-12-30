import { getVerifiedIntegrationCredentials } from "@/lib/integrations/credentials";
import { connectToDatabase } from "@/lib/db";
import IntegrationConnection from "@/models/IntegrationConnection";
import { decryptCredentials } from "@/lib/integrations/crypto";

const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";

interface SendEmailParams {
  toEmail: string;
  toName?: string;
  subject: string;
  htmlContent: string;
}

type DeliveryResult = { success: boolean; error?: string };

async function sendWithGmail({ toEmail, toName, subject, htmlContent }: SendEmailParams): Promise<DeliveryResult> {
  try {
    await connectToDatabase();
    const connection = await IntegrationConnection.findOne({ providerId: "gmail", status: "connected" }).select("+credentialsCiphertext");
    if (!connection?.credentialsCiphertext) return { success: false, error: "Gmail is not connected." };
    const credentials = decryptCredentials(connection.credentialsCiphertext);
    const refreshToken = credentials.refreshToken || "";
    const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || "";
    const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET || "";
    if (!refreshToken || !clientId || !clientSecret) return { success: false, error: "Gmail OAuth refresh credentials are incomplete." };
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" }),
      cache: "no-store", signal: AbortSignal.timeout(15000),
    });
    const token = await tokenResponse.json() as Record<string, unknown>;
    if (!tokenResponse.ok || typeof token.access_token !== "string") return { success: false, error: "Gmail access token refresh failed." };
    const profileResponse = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/profile", {
      headers: { Authorization: "Bearer " + token.access_token }, cache: "no-store", signal: AbortSignal.timeout(12000),
    });
    const profile = await profileResponse.json() as { emailAddress?: string };
    if (!profileResponse.ok || !profile.emailAddress) return { success: false, error: "Could not verify the connected Gmail sender." };
    const safe = (value: string) => value.replace(/[\r\n]/g, " ").replace(/[<>]/g, "");
    const encodedSubject = "=?UTF-8?B?" + Buffer.from(subject, "utf8").toString("base64") + "?=";
    const mime = ["From: " + safe(profile.emailAddress), "To: " + safe(toName ? toName + " <" + toEmail + ">" : toEmail), "Subject: " + encodedSubject, "MIME-Version: 1.0", "Content-Type: text/html; charset=UTF-8", "Content-Transfer-Encoding: 8bit", "", htmlContent].join("\r\n");
    const raw = Buffer.from(mime, "utf8").toString("base64url");
    const sendResponse = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST", headers: { Authorization: "Bearer " + token.access_token, "Content-Type": "application/json" },
      body: JSON.stringify({ raw }), cache: "no-store", signal: AbortSignal.timeout(15000),
    });
    if (!sendResponse.ok) return { success: false, error: "Gmail API rejected the message (HTTP " + sendResponse.status + ")." };
    return { success: true };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : "Gmail delivery failed." };
  }
}

/**
 * Deployment environment credentials are tried before the Integration Centre
 * vault. This prevents an old, still-connected Brevo record from shadowing a
 * newly rotated BREVO_API_KEY. If either key is rejected with 401/403, the next
 * configured credential is tried before the Gmail fallback.
 */
export async function sendNotificationEmail({ toEmail, toName, subject, htmlContent }: SendEmailParams): Promise<DeliveryResult> {
  const gatewayUrl = process.env.TGO_EMAIL_GATEWAY_URL?.trim();
  const gatewaySecret = process.env.TGO_EMAIL_GATEWAY_SECRET?.trim();
  if (gatewayUrl || gatewaySecret) {
    let gatewayError = "TGO email gateway URL and secret must both be configured.";
    if (gatewayUrl && gatewaySecret) {
      try {
        const response = await fetch(gatewayUrl, { method:"POST", headers:{"Content-Type":"application/json",Authorization:`Bearer ${gatewaySecret}`}, body:JSON.stringify({toEmail,toName,subject,htmlContent}), cache:"no-store", signal:AbortSignal.timeout(25000) });
        if (response.ok) return { success:true };
        const detail = await response.text().catch(()=>"");
        gatewayError = `TGO email gateway returned HTTP ${response.status}: ${detail.slice(0,300)}`;
      } catch (error) { gatewayError = error instanceof Error ? error.message : "TGO email gateway request failed."; }
    }
    const gmail = await sendWithGmail({toEmail,toName,subject,htmlContent});
    return {success:gmail.success,error:gmail.success?undefined:`${gatewayError}; Gmail fallback: ${gmail.error || "failed"}`};
  }
  let stored: Record<string, string> | null = null;
  try {
    stored = await getVerifiedIntegrationCredentials("brevo");
  } catch (error) {
    console.error("Brevo integration credential lookup failed:", error instanceof Error ? error.message : "unknown error");
  }

  const envKey = process.env.BREVO_API_KEY?.trim() || "";
  const envSender = process.env.BREVO_SENDER_EMAIL?.trim() || "";
  const storedKey = stored?.apiKey?.trim() || "";
  const storedSender = stored?.senderEmail?.trim() || "";
  const resolvedSender = envSender || storedSender;
  const candidates = [
    ...(envKey && resolvedSender ? [{ apiKey: envKey, senderEmail: resolvedSender, source: "environment" }] : []),
    ...(storedKey && resolvedSender ? [{ apiKey: storedKey, senderEmail: resolvedSender, source: "integration" }] : []),
  ].filter((candidate, index, all) => all.findIndex((item) => item.apiKey === candidate.apiKey && item.senderEmail === candidate.senderEmail) === index);

  let brevoError = "";
  for (const candidate of candidates) {
    try {
      const response = await fetch(BREVO_API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json", "api-key": candidate.apiKey },
        body: JSON.stringify({
          sender: { email: candidate.senderEmail, name: "TGO DevStudio" },
          to: [{ email: toEmail, name: toName || toEmail }],
          subject, htmlContent,
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      });
      if (response.ok) return { success: true };
      const body = await response.text().catch(() => "");
      const ipBlocked = /unrecognised IP address|unrecognized IP address|unauthori[sz]ed ip/i.test(body);
      const blockedIp = body.match(/(?:unrecognised|unrecognized) IP address\s+([0-9a-f:.]+)/i)?.[1] || "";
      brevoError = ipBlocked
        ? "Brevo is blocking TGO's outbound server IP" + (blockedIp ? " " + blockedIp : "") + " through its Authorized IPs security. The API key may be valid; authorize this trusted server IP in Brevo → Settings → Security → Authorized IPs. Do not keep rotating API keys for this specific error." + (body ? " — " + body.slice(0, 240) : "")
        : response.status === 401
          ? "Brevo rejected the configured API key (401 Unauthorized). Confirm BREVO_API_KEY is an active standard v3 API key with no extra spaces or quotation marks." + (body ? " — " + body.slice(0, 240) : "")
          : response.status === 403
            ? "Brevo denied this sender or API key (403 Forbidden). Check the API key permissions and verify the sender address." + (body ? " — " + body.slice(0, 240) : "")
            : "Brevo API error: HTTP " + response.status + (body ? " — " + body.slice(0, 300) : "");
      console.error("Brevo email send failed:", candidate.source, response.status, body.slice(0, 500));
      if ((response.status === 401 || response.status === 403) && candidate.source === "integration") {
        try {
          await connectToDatabase();
          const row = await IntegrationConnection.findOne({ providerId: "brevo" }).select("+credentialsCiphertext");
          if (row) {
            row.status = "error";
            row.lastError = brevoError.slice(0, 300);
            await row.save();
          }
        } catch (updateError) {
          console.error("Could not mark rejected Brevo integration credentials:", updateError instanceof Error ? updateError.message : "unknown error");
        }
      }
      if (response.status < 500 && response.status !== 401 && response.status !== 403) break;
    } catch (error) {
      brevoError = error instanceof Error ? error.message : "Brevo delivery failed.";
      console.error("Brevo email send threw an error:", brevoError);
    }
  }

  if (!candidates.length) brevoError = "Brevo API key or sender email is not configured.";
  const gmail = await sendWithGmail({ toEmail, toName, subject, htmlContent });
  if (gmail.success) return gmail;
  return { success: false, error: [brevoError, "Gmail fallback: " + (gmail.error || "failed")].filter(Boolean).join("; ") };
}
