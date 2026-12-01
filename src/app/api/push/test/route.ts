import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { sendAdminPush } from "@/lib/push/server";
import { getAdminBasePath } from "@/lib/adminPath";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const session = await getAuthenticatedSession(request);
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!session.role?.isFounderRole) return NextResponse.json({ error: "Founder access required." }, { status: 403 });

  const body = await request.json().catch(() => ({}));
  const endpoint = typeof body?.endpoint === "string" ? body.endpoint : "";
  if (!endpoint.startsWith("https://")) return NextResponse.json({ error: "A valid device subscription is required." }, { status: 400 });

  try {
    const result = await sendAdminPush({
      title: "TGO notification test",
      body: "Your device received a test notification from TGO DevStudio Prime.",
      url: getAdminBasePath() + "/settings/notifications",
      category: "notification-test",
      tag: "tgo-notification-test-" + Date.now(),
      forceNativeSound: true,
    }, String(session.user._id), endpoint);

    if (result.sent !== 1 || result.failed > 0) {
      return NextResponse.json({ error: "The push service could not deliver the test notification.", ...result }, { status: 502 });
    }
    return NextResponse.json({ status: "ok", message: "Test notification sent to this device.", ...result });
  } catch (error) {
    console.error("[Push] Test notification failed:", error);
    return NextResponse.json({ error: "Could not send the test notification." }, { status: 500 });
  }
}
