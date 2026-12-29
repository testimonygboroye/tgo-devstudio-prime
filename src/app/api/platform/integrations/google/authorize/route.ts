import { NextRequest, NextResponse } from "next/server";
import { createHmac, randomBytes } from "node:crypto";
import { getServerSession } from "@/lib/auth/serverSession";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const scopes: Record<string, string> = {
  gmail: "https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.metadata",
  google_search_console: "https://www.googleapis.com/auth/webmasters.readonly",
  google_analytics: "https://www.googleapis.com/auth/analytics.readonly",
};
const CALLBACK_PATH = "/api/platform/integrations/google/callback";

function sign(value: string) {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret) throw new Error("OAuth state signing is not configured.");
  return createHmac("sha256", secret).update(value).digest("hex");
}

export async function GET(request: NextRequest) {
  const session = await getServerSession();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!session.role.isFounderRole && !session.role.featurePermissions?.includes("platform.integrations.manage")) {
    return NextResponse.json({ error: "Integration management permission required." }, { status: 403 });
  }

  const provider = request.nextUrl.searchParams.get("provider") || "";
  if (!scopes[provider]) return NextResponse.json({ error: "Unsupported Google integration." }, { status: 400 });

  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID || process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET;
  const missing = [
    ...(!clientId ? ["GOOGLE_CLIENT_ID or GOOGLE_OAUTH_CLIENT_ID"] : []),
    ...(!clientSecret ? ["GOOGLE_CLIENT_SECRET or GOOGLE_OAUTH_CLIENT_SECRET"] : []),
    ...(!process.env.JWT_ACCESS_SECRET ? ["JWT_ACCESS_SECRET"] : []),
  ];
  if (missing.length || !clientId || !clientSecret) {
    return NextResponse.json({ error: "Google OAuth is not ready. Add these production environment variables: " + missing.join(", ") + "." }, { status: 503 });
  }

  // Keep the complete OAuth round trip on the same host. A shared SITE_URL can
  // point at a different deployment host and would lose the browser-bound state
  // cookie (and the admin session) when Google returns.
  const configuredCallback = process.env.GOOGLE_OAUTH_REDIRECT_URI?.trim();
  let callbackUri = request.nextUrl.origin + CALLBACK_PATH;
  if (configuredCallback) {
    try {
      const configured = new URL(configuredCallback);
      if (configured.origin === request.nextUrl.origin && configured.pathname === CALLBACK_PATH) callbackUri = configured.toString();
    } catch {
      return NextResponse.json({ error: "GOOGLE_OAUTH_REDIRECT_URI must be a valid HTTPS callback URL for this same production host." }, { status: 503 });
    }
  }
  const callbackUrl = new URL(callbackUri);
  if (callbackUrl.origin !== request.nextUrl.origin || callbackUrl.pathname !== CALLBACK_PATH) {
    return NextResponse.json({ error: "Google OAuth must return to the same production host that started authorization. Register this host's callback URL in Google Cloud." }, { status: 503 });
  }

  const nonce = randomBytes(24).toString("base64url");
  const callbackEncoded = Buffer.from(callbackUri).toString("base64url");
  const payload = [provider, nonce, String(session.user._id), callbackEncoded].join(".");
  const signedState = payload + "." + sign(payload);

  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", callbackUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", scopes[provider]);
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("include_granted_scopes", "true");
  url.searchParams.set("state", signedState);

  const response = NextResponse.redirect(url);
  response.cookies.set("tgo_google_oauth_state", signedState, {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax",
    path: "/api/platform/integrations/google",
    maxAge: 600,
  });
  return response;
}
