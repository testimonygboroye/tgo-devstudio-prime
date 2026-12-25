import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { verifyPassword } from "@/lib/auth/passwords";
import ScheduledOperation from "@/models/ScheduledOperation";
import User from "@/models/User";
import { processDueOperation } from "@/lib/operations/runner";
import { getAdminBasePath } from "@/lib/adminPath";
import { logAuditAction } from "@/lib/audit/logAction";
import { notifyFounders } from "@/lib/platform/notifications";
export const dynamic = "force-dynamic";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

export async function GET(request: NextRequest) {
  const operationKey = request.nextUrl.searchParams.get("operation") || "";
  const token = request.nextUrl.searchParams.get("token") || "";
  if (!operationKey || !token) return NextResponse.json({ error: "Confirmation link is incomplete." }, { status: 400 });
  await connectToDatabase();
  const operation = await ScheduledOperation.findOne({
    operationKey,
    status: "pending_confirmation",
    confirmationTokenHash: hash(token),
    confirmationExpiresAt: { $gt: new Date() },
    confirmationUsedAt: { $exists: false },
  }).select("+confirmationTokenHash").lean();
  if (!operation) return NextResponse.json({ error: "This confirmation link is invalid, expired, already used, or no longer pending." }, { status: 410 });
  const payload = operation.payload as Record<string, unknown> || {};
  return NextResponse.json({
    status: "ok",
    operation: {
      kind: operation.kind,
      executeAt: operation.executeAt.toISOString(),
      accountCount: Array.isArray(payload.userIds) ? payload.userIds.length : undefined,
    },
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  if (typeof body?.operationKey !== "string" || typeof body?.token !== "string" || typeof body?.password !== "string") return NextResponse.json({ error: "Confirmation details are incomplete." }, { status: 400 });
  await connectToDatabase();
  const now = new Date();
  const operation = await ScheduledOperation.findOne({ operationKey: body.operationKey, status: "pending_confirmation", confirmationTokenHash: hash(body.token), confirmationExpiresAt: { $gt: now }, confirmationUsedAt: { $exists: false } }).select("+confirmationTokenHash");
  if (!operation) return NextResponse.json({ error: "This confirmation link is invalid, expired, already used, or no longer pending." }, { status: 410 });
  const user = await User.findById(operation.createdBy).populate("role");
  if (!user || user.isBanned || !(await verifyPassword(body.password, user.passwordHash))) return NextResponse.json({ error: "Authorized account password verification failed." }, { status: 403 });
  const currentRole = user.role as unknown as { isFounderRole?: boolean; featurePermissions?: string[] };
  const permissionByKind: Record<string,string> = { analytics_rollover: "founder.analytics.rollover", site_lock: "founder.website.access.manage", site_unlock: "founder.website.access.manage", account_deletion: "founder.accounts.delete" };
  const hasCurrentPermission = Boolean(currentRole?.isFounderRole || currentRole?.featurePermissions?.includes("founder.operations.manage") || currentRole?.featurePermissions?.includes(permissionByKind[operation.kind]) || (operation.kind === "analytics_rollover" && currentRole?.featurePermissions?.includes("founder.analytics.archive")) || ((operation.kind === "site_lock" || operation.kind === "site_unlock") && operation.executeAt.getTime() > operation.createdAt.getTime() && currentRole?.featurePermissions?.includes("founder.website.access.schedule")));
  if (!hasCurrentPermission) {
    operation.status = "cancelled"; operation.cancelledAt = now; operation.confirmationTokenHash = undefined; await operation.save();
    return NextResponse.json({ error: "Your permission for this operation has been revoked. The operation was cancelled." }, { status: 403 });
  }
  operation.status = "scheduled";
  operation.confirmedAt = now;
  operation.confirmationUsedAt = now;
  operation.confirmationTokenHash = undefined;
  await operation.save();
  await logAuditAction({ actorId: String(user._id), method: "POST", path: "/api/founder/operations/confirm" });
  if (operation.executeAt.getTime() <= Date.now()) {
    const result = await processDueOperation(operation.operationKey);
    const redirectTo = operation.kind === "analytics_rollover" ? getAdminBasePath() + "/analytics/data-management" : operation.kind === "account_deletion" ? getAdminBasePath() + "/account-management" : getAdminBasePath() + "/website-access";
    return NextResponse.json({ status: "executed", operationKey: operation.operationKey, result, redirectTo });
  }
  void notifyFounders({ category: "system", title: "Scheduled operation confirmed", body: `${operation.kind.replace(/_/g," ")} is confirmed for ${operation.executeAt.toLocaleString("en-GB",{timeZone:"Africa/Lagos"})} (Africa/Lagos).`, href: operation.kind === "analytics_rollover" ? getAdminBasePath() + "/analytics/data-management" : getAdminBasePath() + "/founder-operations", actionLabel: "View schedule", priority: "normal", sourceType: "ScheduledOperation", sourceId: String(operation._id) }).catch(() => undefined);
  return NextResponse.json({ status: "scheduled", operationKey: operation.operationKey, executeAt: operation.executeAt.toISOString(), redirectTo: operation.kind === "analytics_rollover" ? getAdminBasePath() + "/analytics/data-management" : getAdminBasePath() + "/founder-operations" });
}
