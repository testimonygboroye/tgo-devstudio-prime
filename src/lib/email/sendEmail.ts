import { getVerifiedIntegrationCredentials } from "@/lib/integrations/credentials";
const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";

async function sendWithGmail(toEmail: string, toName: string | undefined, subject: string, htmlContent: string): Promise<{ success: boolean; error?: string }> {
  let credentials: Record<string, string> | null = null;
  try { credentials = await getVerifiedIntegrationCredentials("google_gmail"); } catch { return { success: false, error: "Gmail is not connected." }; }
  if (!credentials?.accessToken || !credentials.email) return { success: false, error: "Connect a Gmail mailbox with send permission before using Gmail delivery." };
  const safe = (value: string) => value.replace(/[\r\n]/g, " ").replace(/[<>]/g, "");
  const mime = [
    "From: " + safe(credentials.email),
    "To: " + safe(toEmail),
    "Subject: " + safe(subject),
    "MIME-Version: 1.0",
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: 8bit",
    "", htmlContent,
  ].join("\r\n");
  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST", headers: { Authorization: "Bearer " + credentials.accessToken, "Content-Type": "application/json" },
    body: JSON.stringify({ raw: Buffer.from(mime, "utf8").toString("base64url") }), cache: "no-store", signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) return { success: false, error: "Gmail API delivery failed (HTTP " + response.status + ")." };
  return { success: true };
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
    const gmail = await sendWithGmail(toEmail, toName, subject, htmlContent);
    if (gmail.success) return gmail;
    console.error("Email delivery unavailable: configure Brevo or connect Gmail.", gmail.error || "");
    return { success: false, error: "Email delivery is not configured. Connect Gmail with send permission or configure Brevo sender credentials." };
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
      const gmail = await sendWithGmail(toEmail, toName, subject, htmlContent);
      return gmail.success ? gmail : { success: false, error: `Brevo API error: ${response.status}; Gmail fallback unavailable: ${gmail.error || "unknown error"}` };
    }

    return { success: true };
  } catch (err) {
    console.error("Brevo email send threw an error:", err);
    const gmail = await sendWithGmail(toEmail, toName, subject, htmlContent);
    return gmail.success ? gmail : { success: false, error: "Brevo delivery failed and Gmail fallback is unavailable: " + (gmail.error || "unknown error") };
  }
}
