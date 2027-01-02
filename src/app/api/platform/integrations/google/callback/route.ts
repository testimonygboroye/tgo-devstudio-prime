import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { getServerSession } from "@/lib/auth/serverSession";
import { connectToDatabase } from "@/lib/db";
import User from "@/models/User";
import Role from "@/models/Role";
import IntegrationConnection from "@/models/IntegrationConnection";
import { encryptCredentials, decryptCredentials } from "@/lib/integrations/crypto";
import { writePlatformAuditEvent } from "@/lib/platform/audit";
import { getAdminBasePath } from "@/lib/adminPath";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const names: Record<string, string> = {
  gmail: "Gmail / Google Email",
  google_search_console: "Google Search Console",
  google_analytics: "Google Analytics 4",
};

const CALLBACK_PATH = "/api/platform/integrations/google/callback";
function sign(value: string) {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret) throw new Error("OAuth state signing is not configured.");
  return createHmac("sha256", secret).update(value).digest("hex");
}
function fail(message: string, origin: string) {
  const target = new URL(getAdminBasePath() + "/integrations?oauth_error=" + encodeURIComponent(message), origin);
  return NextResponse.redirect(target);
}

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const params = request.nextUrl.searchParams;
  const code = params.get("code") || "";
  const state = params.get("state") || "";
  const cookie = request.cookies.get("tgo_google_oauth_state")?.value || "";

  // Validate the browser-bound, signed state before relying on a login cookie.
  // OAuth providers return via a cross-site top-level navigation; some host/auth
  // configurations can lose the application session during that round trip.
  if (!state || !cookie || state !== cookie) {
    return fail("Google OAuth state validation failed. Return to the admin portal and start the connection again.", origin);
  }
  const parts = state.split(".");
  if (parts.length !== 5) return fail("Invalid Google OAuth state.", origin);
  const [provider, nonce, userId, callbackEncoded, signature] = parts;
  const payload = [provider, nonce, userId, callbackEncoded].join(".");
  let callbackUri = "";
  try {
    callbackUri = Buffer.from(callbackEncoded, "base64url").toString("utf8");
    const callback = new URL(callbackUri);
    if (callback.origin !== origin || callback.pathname !== CALLBACK_PATH || callback.protocol !== "https:") {
      return fail("Google returned to a different host than the one that started authorization. Start again from this host.", origin);
    }
  } catch {
    return fail("Google OAuth callback host information is invalid. Start authorization again.", origin);
  }
  if (!names[provider] || !nonce || !userId || !signature) {
    return fail("Google OAuth provider or state is invalid.", origin);
  }
  let expected: string;
  try {
    expected = sign(payload);
  } catch {
    return fail("Google OAuth state signing is not configured on this server.", origin);
  }
  const actualBytes = Buffer.from(signature);
  const expectedBytes = Buffer.from(expected);
  if (actualBytes.length !== expectedBytes.length || !timingSafeEqual(actualBytes, expectedBytes)) {
    return fail("Google OAuth state signature is invalid. Start the connection again.", origin);
  }

  try {
    await connectToDatabase();
    const user = await User.findById(userId);
    if (!user || user.isBanned) return fail("The account that started Google authorization is no longer eligible. Sign in again.", origin);
    const role = await Role.findById(user.role);
    if (!role || (!role.isFounderRole && !role.featurePermissions?.includes("platform.integrations.manage"))) {
      return fail("The account that started Google authorization no longer has integration-management permission.", origin);
    }
    const session = await getServerSession();
    if (session && String(session.user._id) !== String(user._id)) {
      return fail("The signed-in account differs from the account that started Google authorization. Sign in with the original account and reconnect.", origin);
    }

    if (params.get("error")) {
      return fail("Google authorization was declined: " + String(params.get("error")).slice(0, 100), origin);
    }
    if (!code) return fail("Google did not return an authorization code. Start the connection again.", origin);

    const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID || process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      return fail("Google OAuth is missing its client ID, client secret or callback URL environment configuration.", origin);
    }

    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: callbackUri,
        grant_type: "authorization_code",
      }),
      cache: "no-store",
    });
    const tokens = await tokenResponse.json() as Record<string, unknown>;
    if (!tokenResponse.ok || typeof tokens.access_token !== "string") {
      console.error("Google OAuth token exchange rejected:", tokenResponse.status, tokens.error || "unknown_error", tokens.error_description || "");
      return fail("Google token exchange failed. Check that the exact callback URL is registered on the same Google OAuth Web client and that the new client secret is active.", origin);
    }

    let grantedScope = String(tokens.scope || "");
    if (provider === "gmail" && !grantedScope.trim()) {
      // Google may omit the scope field from the token exchange response when
      // the grant is unchanged. Ask Google's token-info endpoint for the actual
      // granted scopes rather than saving an empty scope and marking Gmail connected.
      const infoResponse = await fetch("https://oauth2.googleapis.com/tokeninfo?access_token=" + encodeURIComponent(String(tokens.access_token)), {
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      const tokenInfo = await infoResponse.json().catch(() => ({})) as { scope?: string; error_description?: string };
      if (infoResponse.ok) grantedScope = String(tokenInfo.scope || "");
    }
    if (provider === "gmail") {
      const granted = grantedScope.split(/\\s+/).filter(Boolean);
      if (!granted.includes("https://www.googleapis.com/auth/gmail.modify") && !granted.includes("https://mail.google.com/")) {
        return fail("Google sign-in completed, but the account did not grant Gmail inbox modify access. Restart Gmail authorization, approve the Gmail permission on Google's consent screen, and confirm the same Google account is selected.", origin);
      }
    }

    const category = provider === "google_search_console" ? "search" : provider === "gmail" ? "email" : "analytics";
    const existing = await IntegrationConnection.findOne({ providerId: provider }).select("+credentialsCiphertext");
    let previousRefreshToken = "";
    try {
      if (existing?.credentialsCiphertext) previousRefreshToken = decryptCredentials(existing.credentialsCiphertext).refreshToken || "";
    } catch { /* A new Google authorization may replace an unreadable old credential. */ }
    const refreshToken = typeof tokens.refresh_token === "string" && tokens.refresh_token
      ? tokens.refresh_token
      : previousRefreshToken;
    if (!refreshToken) {
      return fail("Google did not issue a refresh token. Remove the existing TGO DevStudio authorization from your Google Account security settings, then reconnect and approve offline access.", origin);
    }

    const ciphertext = encryptCredentials({
      accessToken: String(tokens.access_token),
      refreshToken,
      expiresAt: String(Date.now() + Number(tokens.expires_in || 3600) * 1000),
      scope: grantedScope,
      tokenType: String(tokens.token_type || "Bearer"),
    });
    const row = await IntegrationConnection.findOneAndUpdate(
      { providerId: provider },
      {
        $set: {
          displayName: names[provider],
          category,
          status: "connected",
          credentialsCiphertext: ciphertext,
          credentialNames: ["Google OAuth access token", "Refresh token"],
          lastVerifiedAt: new Date(),
          lastError: "",
          updatedBy: String(user._id),
        },
        $setOnInsert: { createdBy: String(user._id) },
      },
      { upsert: true, new: true, runValidators: true },
    );
    await writePlatformAuditEvent({
      actorType: "human",
      actorId: String(user._id),
      actorLabel: user.name,
      action: "integration.google_oauth_connected",
      module: "integrations",
      targetType: "IntegrationConnection",
      targetId: String(row._id),
      outcome: "success",
      metadata: { providerId: provider, scope: grantedScope },
    });

    const response = NextResponse.redirect(new URL(getAdminBasePath() + "/integrations?oauth_success=" + encodeURIComponent(provider), origin));
    response.cookies.delete("tgo_google_oauth_state");
    return response;
  } catch (error) {
    console.error("Google OAuth callback failed", error);
    return fail("Could not complete Google authorization. Check server logs and OAuth configuration.", origin);
  }
}
