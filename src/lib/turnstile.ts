import { connectToDatabase } from "@/lib/db";
import PublicSiteSettings from "@/models/PublicSiteSettings";

const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export async function verifyTurnstileToken(token: string, remoteIp?: string): Promise<boolean> {
  if (process.env.TURNSTILE_ENABLED === "false" || process.env.NEXT_PUBLIC_TURNSTILE_ENABLED === "false") return true;
  try {
    await connectToDatabase();
    const settings = await PublicSiteSettings.findOne().select("turnstileEnabled").lean();
    if (settings?.turnstileEnabled === false) return true;
  } catch (error) {
    console.error("Could not load Cloudflare verification setting:", error);
  }

  const secretKey = process.env.TURNSTILE_SECRET_KEY;

  if (!secretKey) {
    console.error("Turnstile verification skipped: TURNSTILE_SECRET_KEY not configured.");
    return false;
  }

  if (!token) {
    return false;
  }

  const formData = new URLSearchParams();
  formData.append("secret", secretKey);
  formData.append("response", token);
  if (remoteIp) {
    formData.append("remoteip", remoteIp);
  }

  try {
    const response = await fetch(TURNSTILE_VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: formData.toString(),
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      console.error("Cloudflare Turnstile verification returned HTTP", response.status);
      return false;
    }
    const data = await response.json();
    if (data.success !== true) {
      const codes = Array.isArray(data["error-codes"]) ? data["error-codes"].filter((code: unknown) => typeof code === "string") : [];
      console.warn("Cloudflare Turnstile rejected a token:", codes.join(", ") || "unspecified verification failure");
    }
    return data.success === true;
  } catch (err) {
    console.error("Turnstile verification request failed:", err);
    return false;
  }
}
