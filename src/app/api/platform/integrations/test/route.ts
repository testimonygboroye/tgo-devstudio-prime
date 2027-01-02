import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/serverSession";
import { connectToDatabase } from "@/lib/db";
import IntegrationConnection from "@/models/IntegrationConnection";
import { getIntegrationProvider } from "@/lib/integrations/registry";
import { decryptCredentials, encryptCredentials } from "@/lib/integrations/crypto";
import { getVerifiedIntegrationCredentials } from "@/lib/integrations/credentials";
import { writePlatformAuditEvent } from "@/lib/platform/audit";
export const dynamic = "force-dynamic";
const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });
async function verify(providerId: string, credentials: Record<string, string>): Promise<void> {
  const controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    let response: Response;
    if (providerId === "brevo") {
      const accountResponse = await fetch("https://api.brevo.com/v3/account", { headers: { "api-key": credentials.apiKey, accept: "application/json" }, signal: controller.signal, cache: "no-store" });
      if (!accountResponse.ok) {
        const detail = await accountResponse.text().catch(() => "");
        if (/unrecognised IP address|unrecognized IP address|unauthori[sz]ed ip/i.test(detail)) {
          const ip = detail.match(/(?:unrecognised|unrecognized) IP address\s+([0-9a-f:.]+)/i)?.[1] || "";
          throw new Error("Brevo is blocking this TGO server's outbound IP" + (ip ? " " + ip : "") + " under Authorized IPs security. This is an IP allowlist restriction, not proof that the API key is invalid. Authorize the trusted server IP in Brevo → Settings → Security → Authorized IPs, then test again. Brevo response: " + detail.slice(0, 180));
        }
        if (accountResponse.status === 401 || accountResponse.status === 403) throw new Error("Brevo rejected the API key or its permissions. Confirm that this is an active standard v3 API key with the required permissions. Brevo response: " + detail.slice(0, 180));
        throw new Error("Brevo account verification returned HTTP " + accountResponse.status + ". " + detail.slice(0, 180));
      }
      const senderEmail = String(credentials.senderEmail || "").trim().toLowerCase();
      const senderResponse = await fetch("https://api.brevo.com/v3/senders", { headers: { "api-key": credentials.apiKey, accept: "application/json" }, signal: controller.signal, cache: "no-store" });
      if (!senderResponse.ok) throw new Error("Brevo accepted the API key, but sender verification could not be completed (HTTP " + senderResponse.status + ").");
      const senderPayload = await senderResponse.json().catch(() => ({}));
      const sender = (Array.isArray(senderPayload.senders) ? senderPayload.senders : []).find((item: { email?: string }) => String(item.email || "").trim().toLowerCase() === senderEmail);
      if (!senderEmail || !sender || sender.active !== true) {
        throw new Error("Brevo API access is valid, but the configured sender " + (senderEmail || "(empty)") + " is missing or not active/verified. Verify this exact sender in Brevo, then test again.");
      }
      return;
    }
    else if (providerId === "gmail") {
      response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=1", { headers: { Authorization: "Bearer " + credentials.accessToken, accept: "application/json" }, signal: controller.signal, cache: "no-store" });
      if (!response.ok) {
        const detail = await response.json().catch(() => ({})) as { error?: { message?: string; status?: string; errors?: Array<{ reason?: string; message?: string }> } };
        const reason = String(detail.error?.errors?.[0]?.reason || detail.error?.status || "").toLowerCase();
        const providerMessage = String(detail.error?.message || "Google did not provide an explanation.").slice(0, 220);
        if (response.status === 401) throw new Error("Google rejected the saved Gmail access token (HTTP 401). Reconnect the Gmail account from Integration Centre, approve the requested inbox permission, and complete the Google consent screen. Google: " + providerMessage);
        if (response.status === 403 && (reason.includes("accessnotconfigured") || /has not been used|is disabled/i.test(providerMessage))) throw new Error("Gmail API is not enabled for the Google Cloud project behind this OAuth client. In Google Cloud Console, select the same project as the OAuth client, enable Gmail API, wait a few minutes, then click Verify inbox access again. Google: " + providerMessage);
        if (response.status === 403) throw new Error("Google accepted the OAuth sign-in but denied Gmail inbox access (HTTP 403). Confirm the Google account is a test user if the OAuth app is in Testing, enable Gmail API for the OAuth client's project, and reconnect while granting https://www.googleapis.com/auth/gmail.modify. Google reason: " + (reason || "insufficient permission") + ". " + providerMessage);
        throw new Error("Gmail inbox verification failed (HTTP " + response.status + "). " + providerMessage);
      }
      return;
    }
    else if (providerId === "google_search_console") response = await fetch("https://searchconsole.googleapis.com/webmasters/v3/sites", { headers: { Authorization: "Bearer " + credentials.accessToken, accept: "application/json" }, signal: controller.signal, cache: "no-store" });
    else if (providerId === "google_analytics") response = await fetch("https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=1", { headers: { Authorization: "Bearer " + credentials.accessToken, accept: "application/json" }, signal: controller.signal, cache: "no-store" });
    else if (providerId === "paystack") response = await fetch("https://api.paystack.co/balance", { headers: { Authorization: `Bearer ${credentials.secretKey}`, accept: "application/json" }, signal: controller.signal, cache: "no-store" });
    else if (providerId === "github") {
      response = await fetch("https://api.github.com/user", { headers: { Authorization: `Bearer ${credentials.token}`, accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }, signal: controller.signal, cache: "no-store" });
      if (!response.ok) throw new Error("GitHub rejected the configured token.");
      const allowedRepositories = String(credentials.allowedRepositories || "").split(/[\s,;]+/).map((value: string) => value.trim()).filter(Boolean);
      if (!allowedRepositories.length) throw new Error("Add at least one owner/repository to the allowed repositories field.");
      for (const repository of allowedRepositories) {
        if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)) throw new Error("Invalid allowed repository format: " + repository);
        const repositoryResponse = await fetch("https://api.github.com/repos/" + repository, { headers: { Authorization: `Bearer ${credentials.token}`, accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }, signal: controller.signal, cache: "no-store" });
        if (!repositoryResponse.ok) throw new Error("GitHub token cannot access " + repository + " (HTTP " + repositoryResponse.status + ").");
        const repositoryData = await repositoryResponse.json();
        if (repositoryData.permissions?.push !== true) throw new Error("GitHub token needs Contents: Read and write access to " + repository + ".");
      }
    }
    else if (providerId === "vercel") response = await fetch("https://api.vercel.com/v2/user", { headers: { Authorization: `Bearer ${credentials.token}`, accept: "application/json" }, signal: controller.signal, cache: "no-store" });
    else if (providerId === "whatsapp_cloud_api") {
      const senderResponse = await fetch("https://graph.facebook.com/v22.0/" + encodeURIComponent(credentials.phoneNumberId) + "?fields=display_phone_number,verified_name", { headers: { Authorization: "Bearer " + credentials.accessToken, accept: "application/json" }, signal: controller.signal, cache: "no-store" });
      if (!senderResponse.ok) {
        if (senderResponse.status === 401 || senderResponse.status === 403) throw new Error("Meta rejected the WhatsApp sender token or permissions.");
        throw new Error("Meta sender verification returned HTTP " + senderResponse.status + ".");
      }
      if (credentials.verificationTemplateName) {
        const templateUrl = new URL("https://graph.facebook.com/v22.0/" + encodeURIComponent(credentials.businessAccountId) + "/message_templates");
        templateUrl.searchParams.set("name", credentials.verificationTemplateName);
        templateUrl.searchParams.set("status", "APPROVED");
        const templateResponse = await fetch(templateUrl, { headers: { Authorization: "Bearer " + credentials.accessToken, accept: "application/json" }, signal: controller.signal, cache: "no-store" });
        const templatePayload = await templateResponse.json().catch(() => ({}));
        if (!templateResponse.ok) throw new Error("Meta sender access works, but authentication-template verification failed (HTTP " + templateResponse.status + ").");
        const approved = (Array.isArray(templatePayload.data) ? templatePayload.data : []).find((item: { name?: string; status?: string; category?: string; language?: string }) => item.name === credentials.verificationTemplateName && item.status === "APPROVED" && item.category === "AUTHENTICATION" && (!credentials.verificationTemplateLanguage || item.language === credentials.verificationTemplateLanguage));
        if (!approved) throw new Error("The configured WhatsApp verification template is not approved as AUTHENTICATION in the selected language.");
      }
      return;
    }
    else if (providerId === "twilio") {
      const authorization = "Basic " + Buffer.from(credentials.accountSid + ":" + credentials.authToken).toString("base64");
      const accountResponse = await fetch("https://api.twilio.com/2010-04-01/Accounts/" + encodeURIComponent(credentials.accountSid) + ".json", { headers: { Authorization: authorization }, signal: controller.signal, cache: "no-store" });
      if (!accountResponse.ok) {
        if (accountResponse.status === 401 || accountResponse.status === 403) throw new Error("Twilio rejected the account SID or auth token.");
        throw new Error("Twilio account verification returned HTTP " + accountResponse.status + ".");
      }
      if (credentials.messagingServiceSid) {
        response = await fetch("https://messaging.twilio.com/v1/Services/" + encodeURIComponent(credentials.messagingServiceSid), { headers: { Authorization: authorization }, signal: controller.signal, cache: "no-store" });
      } else if (credentials.fromNumber) {
        response = await fetch("https://api.twilio.com/2010-04-01/Accounts/" + encodeURIComponent(credentials.accountSid) + "/IncomingPhoneNumbers.json?PhoneNumber=" + encodeURIComponent(credentials.fromNumber), { headers: { Authorization: authorization }, signal: controller.signal, cache: "no-store" });
      } else {
        throw new Error("Twilio account access is valid, but no verified SMS sender number or Messaging Service SID is configured.");
      }
    }
    else throw new Error("A dedicated OAuth flow is required for this provider.");
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) throw new Error("The provider rejected these credentials or their permissions.");
      throw new Error(`Provider verification returned HTTP ${response.status}.`);
    }
    if (providerId === "twilio" && credentials.fromNumber && !credentials.messagingServiceSid) {
      const senderPayload = await response.json().catch(() => ({}));
      const normalized = credentials.fromNumber.replace(/[^0-9]/g, "");
      const senderExists = (Array.isArray(senderPayload.incoming_phone_numbers) ? senderPayload.incoming_phone_numbers : []).some((item: { phone_number?: string }) => String(item.phone_number || "").replace(/[^0-9]/g, "") === normalized);
      if (!senderExists) throw new Error("Twilio account access is valid, but the configured sender number is not an active phone number on this account.");
    }
  } finally { clearTimeout(timeout); }
}
export async function POST(request: NextRequest) {
  const session = await getServerSession();
  if (!session) return fail("Authentication required.", 401);
  if (!session.role.isFounderRole && !session.role.featurePermissions?.includes("platform.integrations.manage")) return fail("Integration management permission required.", 403);
  let body: Record<string, unknown>; try { body = await request.json(); } catch { return fail("Invalid request body."); }
  const providerId = typeof body.providerId === "string" ? body.providerId : "";
  const provider = getIntegrationProvider(providerId); if (!provider) return fail("Unknown provider.");
  if (!provider.testable) return fail("This connector requires OAuth authorization and cannot be tested with an API key.", 409);
  await connectToDatabase();
  const row = await IntegrationConnection.findOne({ providerId }).select("+credentialsCiphertext");
  if (!row || row.status === "disconnected") return fail("Save active credentials before testing this connection.", 409);
  const preservePaystackVerification = providerId === "paystack" && Boolean(row.lastVerifiedAt) && (row.status === "connected" || row.status === "error");
  let errorMessage = "";
  try {
    let storedCredentials: Record<string, string> = {};
    try { storedCredentials = decryptCredentials(row.credentialsCiphertext); }
    catch (error) { if (providerId !== "paystack" || !process.env.PAYSTACK_SECRET_KEY) throw error; }
    let credentials: Record<string, string> | null = providerId === "gmail" || providerId === "google_search_console" || providerId === "google_analytics"
      ? await getVerifiedIntegrationCredentials(providerId)
      : { ...storedCredentials };
    if (!credentials) throw new Error(providerId === "gmail" ? "Gmail inbox access requires reconnecting Google and granting the Gmail modify permission." : "Google OAuth authorization has expired or could not be refreshed. Reconnect the Google account.");
    // Prefer the production mail/SMS environment values during verification so an older encrypted form entry cannot mask a working provider setup.
    if (providerId === "brevo") {
      credentials = {
        ...credentials,
        apiKey: process.env.BREVO_API_KEY || credentials.apiKey || "",
        senderEmail: process.env.BREVO_SENDER_EMAIL || credentials.senderEmail || "",
      };
    }
    if (providerId === "paystack") {
      credentials = { ...credentials, secretKey: credentials.secretKey || process.env.PAYSTACK_SECRET_KEY || "", webhookSecret: credentials.webhookSecret || process.env.PAYSTACK_WEBHOOK_SECRET || "" };
    }
    if (providerId === "twilio") {
      credentials = {
        ...credentials,
        accountSid: process.env.TWILIO_ACCOUNT_SID || credentials.accountSid || "",
        authToken: process.env.TWILIO_AUTH_TOKEN || credentials.authToken || "",
        fromNumber: process.env.TWILIO_SMS_FROM || credentials.fromNumber || "",
        messagingServiceSid: process.env.TWILIO_MESSAGING_SERVICE_SID || credentials.messagingServiceSid || "",
      };
    }
    await verify(providerId, credentials);
    if (providerId === "brevo" || providerId === "twilio") {
      row.credentialsCiphertext = encryptCredentials(credentials);
      row.credentialNames = providerId === "brevo"
        ? ["API key", "Verified sender email"]
        : ["Account SID", "Auth token", ...(credentials.fromNumber ? ["Verified SMS sender number"] : []), ...(credentials.messagingServiceSid ? ["Messaging Service SID"] : [])];
    }
    row.status = "connected"; row.lastVerifiedAt = new Date(); row.lastError = "";
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : "Connection test failed.";
    // A transient failed re-check must not revoke a previously successful verification.
    // Saving/replacing credentials sets status back to "configured", so an old success
    // is never carried across a credential change.
    if (providerId === "paystack") {
      if (!preservePaystackVerification) row.lastVerifiedAt = undefined;
      row.status = preservePaystackVerification ? "connected" : "error";
    } else row.status = "error";
    row.lastError = errorMessage.slice(0, 300);
  }
  row.updatedBy = String(session.user._id); await row.save();
  await writePlatformAuditEvent({ actorType: "human", actorId: String(session.user._id), actorLabel: session.user.name, action: "integration.connection_tested", module: "integrations", targetType: "IntegrationConnection", targetId: String(row._id), outcome: errorMessage ? "failure" : "success", metadata: { providerId, status: row.status } });
  if (errorMessage) return fail(errorMessage, 502);
  return NextResponse.json({ status: row.status, lastVerifiedAt: row.lastVerifiedAt, message: "Provider credentials were accepted by the provider's read-only verification endpoint." });
}
