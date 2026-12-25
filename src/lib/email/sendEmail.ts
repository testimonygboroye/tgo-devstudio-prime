import { getVerifiedIntegrationCredentials } from "@/lib/integrations/credentials";
import { connectToDatabase } from "@/lib/db";
import IntegrationConnection from "@/models/IntegrationConnection";
import { decryptCredentials } from "@/lib/integrations/crypto";
const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";

async function sendWithGmail({ toEmail, toName, subject, htmlContent }: SendEmailParams): Promise<{ success: boolean; error?: string }> {
  try {
    await connectToDatabase();
    const connection = await IntegrationConnection.findOne({ providerId: "gmail", status: "connected" }).select("+credentialsCiphertext");
    if (!connection?.credentialsCiphertext) return { success: false, error: "Gmail is not connected." };
    const credentials = decryptCredentials(connection.credentialsCiphertext);
    const refreshToken = credentials.refreshToken || "";
    const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || "";
    const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET || "";
    if (!refreshToken || !clientId || !clientSecret) return { success: false, error: "Gmail OAuth refresh credentials are incomplete." };
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" }), cache: "no-store", signal: AbortSignal.timeout(15000) });
    const token = await tokenResponse.json() as Record<string, unknown>;
    if (!tokenResponse.ok || typeof token.access_token !== "string") return { success: false, error: "Gmail access token refresh failed." };
    const profileResponse = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/profile", { headers: { Authorization: "Bearer " + token.access_token }, cache: "no-store", signal: AbortSignal.timeout(12000) });
    const profile = await profileResponse.json() as { emailAddress?: string };
    if (!profileResponse.ok || !profile.emailAddress) return { success: false, error: "Could not verify the connected Gmail sender." };
    const safe = (value: string) => value.replace(/[\r\n]/g, " ").replace(/[<>]/g, "");
    const encodedSubject = "=?UTF-8?B?" + Buffer.from(subject, "utf8").toString("base64") + "?=";
    const mime = ["From: " + safe(profile.emailAddress), "To: " + safe(toName ? toName + " <" + toEmail + ">" : toEmail), "Subject: " + encodedSubject, "MIME-Version: 1.0", "Content-Type: text/html; charset=UTF-8", "Content-Transfer-Encoding: 8bit", "", htmlContent].join("\\r\\n");
    const raw = Buffer.from(mime, "utf8").toString("base64url");
    const sendResponse = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", { method: "POST", headers: { Authorization: "Bearer " + token.access_token, "Content-Type": "application/json" }, body: JSON.stringify({ raw }), cache: "no-store", signal: AbortSignal.timeout(15000) });
    if (!sendResponse.ok) return { success: false, error: "Gmail API rejected the message (HTTP " + sendResponse.status + ")." };
    return { success: true };
  } catch (error) { return { success: false, error: error instanceof Error ? error.message : "Gmail delivery failed." }; }
}

interface SendEmailParams {
  toEmail: string;
  toName?: string;
  subject: string;
  htmlContent: string;
}

export async function sendNotificationEmail({
  toEmail,
  toName,
  subject,
  htmlContent,
}: SendEmailParams): Promise<{ success: boolean; error?: string }> {
  let credentials: Record<string, string> | null = null;
  try {
    credentials = await getVerifiedIntegrationCredentials("brevo");
  } catch (error) {
    console.error("Brevo integration credential lookup failed:", error instanceof Error ? error.message : "unknown error");
  }
  const apiKey = credentials?.apiKey || process.env.BREVO_API_KEY;
  const senderEmail = credentials?.senderEmail || process.env.BREVO_SENDER_EMAIL;

  if (!apiKey || !senderEmail) {
    console.error("Brevo email skipped: BREVO_API_KEY or BREVO_SENDER_EMAIL not configured.");
    return await sendWithGmail({ toEmail, toName, subject, htmlContent });
  }

  try {
    const response = await fetch(BREVO_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "api-key": apiKey,
      },
      body: JSON.stringify({
        sender: { email: senderEmail, name: "TGO DevStudio Prime" },
        to: [{ email: toEmail, name: toName || toEmail }],
        subject,
        htmlContent,
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      console.error("Brevo email send failed:", response.status, errorBody);
      const gmail = await sendWithGmail({ toEmail, toName, subject, htmlContent });
      return gmail.success ? gmail : { success: false, error: `Brevo API error: ${response.status}; Gmail fallback: ${gmail.error || "failed"}` };
    }

    return { success: true };
  } catch (err) {
    console.error("Brevo email send threw an error:", err);
    const gmail = await sendWithGmail({ toEmail, toName, subject, htmlContent });
    return gmail.success ? gmail : { success: false, error: gmail.error || (err instanceof Error ? err.message : "Email delivery failed.") };
  }
}
