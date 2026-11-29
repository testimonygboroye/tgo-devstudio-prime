import { NextRequest, NextResponse } from "next/server";
import { authorizePlatformCron } from "@/lib/platform/cronAuth";
import { processPendingAIChatRetries } from "@/lib/ai/chatbot-runtime";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 50;

export async function GET(request: NextRequest) {
  if (!(await authorizePlatformCron(request))) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  try {
    const result = await processPendingAIChatRetries(2);
    return NextResponse.json({ status: "ok", ...result });
  } catch (error) {
    console.error("[AI Recovery] Chat recovery worker failed:", error);
    return NextResponse.json({ status: "error", message: "AI chat recovery could not complete this run." }, { status: 500 });
  }
}
