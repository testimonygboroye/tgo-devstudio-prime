import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { authorizePlatformCron } from "@/lib/platform/cronAuth";
import { captureApprovedPlatformActivityLearning } from "@/lib/ai/platform-activity-learning";

export const maxDuration = 30;

async function runActivityLearning(request: NextRequest) {
  if (!(await authorizePlatformCron(request))) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectToDatabase();
    const result = await captureApprovedPlatformActivityLearning();
    return NextResponse.json({ ok: true, status: "completed", ...result });
  } catch (error) {
    console.error("[Platform Activity Learning] Scheduled review failed:", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ ok: false, error: "Platform activity learning failed" }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  return runActivityLearning(request);
}

export async function POST(request: NextRequest) {
  return runActivityLearning(request);
}
