import { NextRequest, NextResponse } from "next/server";
import { authorizePlatformCron } from "@/lib/platform/cronAuth";
import { processQueuedCommunicationsAITasks } from "@/lib/ai/communicationsTaskRunner";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 50;

export async function GET(request: NextRequest) {
  if (!(await authorizePlatformCron(request))) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const result = await processQueuedCommunicationsAITasks(1);
    return NextResponse.json({ status: "ok", ...result });
  } catch (error) {
    console.error("[AI Communications Tasks] Worker failed:", error);
    return NextResponse.json(
      { status: "error", message: "The AI communications task worker could not complete this run." },
      { status: 500 },
    );
  }
}
