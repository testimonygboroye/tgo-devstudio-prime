import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { getAuthenticatedSession } from "@/lib/auth/session";
import Visitor from "@/models/Visitor";
import { ANALYTICS_BOT_USER_AGENT_PATTERN } from "@/lib/analytics/reporting";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ID_PATTERN = /^[a-zA-Z0-9-]{12,80}$/;

export async function POST(request: NextRequest) {
  try {
    const userAgent = request.headers.get("user-agent") || "";
    const host = (request.headers.get("x-forwarded-host") || request.headers.get("host") || "")
      .split(",")[0].trim().toLowerCase().split(":")[0];
    const isPreview = host.endsWith(".vercel.app") && !["tgo-devstudio-prime.vercel.app", "tgo-devstudio-prime-testimonygboroye.vercel.app"].includes(host);
    if (isPreview || new RegExp(ANALYTICS_BOT_USER_AGENT_PATTERN, "i").test(userAgent)) {
      return NextResponse.json({ status: "ok", ignored: true }, { headers: { "Cache-Control": "no-store" } });
    }

    const session = await getAuthenticatedSession(request);
    const body = await request.json().catch(() => ({}));
    const surface = body?.surface === "client" || body?.surface === "admin" ? body.surface : "public";
    if (session && session.user.accountType !== "client" && surface !== "admin") return NextResponse.json({ status: "ok", ignored: true }, { headers: { "Cache-Control": "no-store" } });
    if (!session && surface !== "public") return NextResponse.json({ status: "ok", ignored: true }, { headers: { "Cache-Control": "no-store" } });
    if (session?.user.accountType === "client" && surface === "admin") return NextResponse.json({ status: "ok", ignored: true }, { headers: { "Cache-Control": "no-store" } });
    const visitorId = request.cookies.get("tgo_visitor_id")?.value ||
      (typeof body?.visitorId === "string" && ID_PATTERN.test(body.visitorId) ? body.visitorId : "");
    if (!visitorId || !ID_PATTERN.test(visitorId)) {
      return NextResponse.json({ status: "ok", tracked: false }, { headers: { "Cache-Control": "no-store" } });
    }

    await connectToDatabase();
    const now = new Date();
    const result = await Visitor.updateOne(
      { visitorId, ...(surface === "admin" ? {} : { isInternal: { $ne: true } }) },
      { $max: { lastActiveAt: now }, ...(surface === "admin" ? { $set: { isInternal: false } } : {}) }
    );

    return NextResponse.json(
      { status: "ok", tracked: result.matchedCount > 0, at: now.toISOString() },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[TGO Analytics] Presence heartbeat failed:", error);
    return NextResponse.json({ status: "error" }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
