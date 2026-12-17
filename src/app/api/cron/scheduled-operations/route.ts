import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { authorizePlatformCron } from "@/lib/platform/cronAuth";
import ScheduledOperation from "@/models/ScheduledOperation";
import { rolloverAnalytics } from "@/lib/analytics/periods";
import WebsiteAccessControl from "@/models/WebsiteAccessControl";
import User from "@/models/User";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  if (!(await authorizePlatformCron(request))) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  await connectToDatabase();
  const due = await ScheduledOperation.findOneAndUpdate(
    { status: "scheduled", executeAt: { $lte: new Date() } },
    { $set: { status: "processing", processingStartedAt: new Date() } },
    { sort: { executeAt: 1 }, new: true },
  );
  if (!due) return NextResponse.json({ status: "ok", processed: 0 });
  try {
    if (due.kind === "analytics_rollover") {
      const result = await rolloverAnalytics(due.createdBy, "scheduled");
      due.payload = { ...due.payload, result };
    } else if (due.kind === "site_lock" || due.kind === "site_unlock") {
      await WebsiteAccessControl.findOneAndUpdate({}, { $set: { mode: due.kind === "site_lock" ? "locked" : "unlocked", changedAt: new Date(), changedBy: due.createdBy, operationId: due.operationKey } }, { upsert: true, new: true });
    } else if (due.kind === "account_deletion") {
      const ids = Array.isArray((due.payload as any)?.userIds) ? (due.payload as any).userIds : [];
      const founderRole = await (await import("@/models/Role")).default.findOne({ isFounderRole: true }).select("_id").lean();
      if (!founderRole?._id) throw new Error("Founder role could not be resolved; account deletion was blocked for safety.");
      const safeIds = ids.filter((id: string) => typeof id === "string" && /^[a-f0-9]{24}$/i.test(id));
      await User.updateMany({ _id: { $in: safeIds } }, { $inc: { refreshTokenVersion: 1 } });
      await User.deleteMany({ _id: { $in: safeIds }, role: { $ne: founderRole?._id } });
    }
    due.status = "completed";
    due.completedAt = new Date();
    await due.save();
    return NextResponse.json({ status: "ok", processed: 1, operationKey: due.operationKey });
  } catch (error) {
    due.status = "failed";
    due.lastError = error instanceof Error ? error.message.slice(0, 1000) : "Operation failed.";
    await due.save();
    return NextResponse.json({ status: "error", processed: 1, error: due.lastError }, { status: 500 });
  }
}
