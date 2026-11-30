import { NextRequest, NextResponse } from "next/server";
import { authorizePlatformCron } from "@/lib/platform/cronAuth";
import { connectToDatabase } from "@/lib/db";
import AIAutomationControl from "@/models/AIAutomationControl";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  if (!(await authorizePlatformCron(request))) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  await connectToDatabase();
  const control = await AIAutomationControl.findOne({ key: "global" }).select("schedulerEnabled").lean();
  return NextResponse.json(
    { schedulerEnabled: control?.schedulerEnabled !== false, checkedAt: new Date().toISOString() },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
