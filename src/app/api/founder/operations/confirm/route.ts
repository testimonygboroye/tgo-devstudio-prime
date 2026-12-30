import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { verifyPassword } from "@/lib/auth/passwords";
import ScheduledOperation from "@/models/ScheduledOperation";
import User from "@/models/User";
import Role from "@/models/Role";
import { processDueOperation } from "@/lib/operations/runner";
import { getAdminBasePath } from "@/lib/adminPath";
import { getPublicSiteUrl } from "@/lib/site-url";
import { logAuditAction } from "@/lib/audit/logAction";
import { notifyFounders, notifyUser } from "@/lib/platform/notifications";
import { sendNotificationEmail } from "@/lib/email/sendEmail";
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
      confirmationPhrase: ({ analytics_rollover:"CONFIRM ANALYTICS ROLLOVER", site_lock:"CONFIRM WEBSITE LOCK", site_unlock:"CONFIRM WEBSITE UNLOCK", account_deletion:"CONFIRM ACCOUNT DELETION" } as Record<string,string>)[operation.kind],
    },
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  if (typeof body?.operationKey !== "string" || typeof body?.token !== "string" || typeof body?.email !== "string" || typeof body?.password !== "string" || typeof body?.confirmationPhrase !== "string") return NextResponse.json({ error: "Founder confirmation details are incomplete." }, { status: 400 });
  await connectToDatabase();
  const now = new Date();
  const operation = await ScheduledOperation.findOne({ operationKey: body.operationKey, status: "pending_confirmation", confirmationTokenHash: hash(body.token), confirmationExpiresAt: { $gt: now }, confirmationUsedAt: { $exists: false } }).select("+confirmationTokenHash");
  if (!operation) return NextResponse.json({ error: "This confirmation link is invalid, expired, already used, or no longer pending." }, { status: 410 });
  const founderRole = await Role.findOne({ isFounderRole: true }).select("_id").lean();
  const user = founderRole ? await User.findOne({ role: founderRole._id, accountType: "staff", isBanned: { $ne: true }, email: body.email.trim().toLowerCase() }).select("+passwordHash").populate("role") : null;
  if (!user || !(await verifyPassword(body.password, user.passwordHash))) return NextResponse.json({ error: "Only the Founder account can authenticate this confirmation." }, { status: 403 });
  const requiredPhrase: Record<string,string> = { analytics_rollover:"CONFIRM ANALYTICS ROLLOVER", site_lock:"CONFIRM WEBSITE LOCK", site_unlock:"CONFIRM WEBSITE UNLOCK", account_deletion:"CONFIRM ACCOUNT DELETION" };
  if (body.confirmationPhrase.trim().toUpperCase() !== requiredPhrase[operation.kind]) return NextResponse.json({ error: "The Founder confirmation phrase does not match this operation." }, { status: 400 });
  if (body.action === "reject") {
    operation.status = "cancelled"; operation.cancelledAt = new Date(); operation.confirmationUsedAt = new Date(); operation.confirmationTokenHash = undefined; operation.lastError = "Founder rejected this operation request."; await operation.save();
    const initiator = await User.findById(operation.createdBy).select("name email").lean();
    const rejectionBody = `Your ${operation.kind.replace(/_/g," ")} request was rejected by the Founder. No change was executed.`;
    await notifyUser(operation.createdBy, { category:"system", title:"Founder rejected your operation request", body:rejectionBody, href:getAdminBasePath()+"/founder-operations", actionLabel:"View operation", priority:"high", sourceType:"ScheduledOperation", sourceId:String(operation._id) }).catch(()=>undefined);
    if (initiator?.email) void sendNotificationEmail({toEmail:initiator.email,toName:initiator.name,subject:"TGO DevStudio operation request rejected",htmlContent:`<div style="font-family:Arial,sans-serif;max-width:620px;margin:auto;padding:28px;color:#172033"><h2 style="color:#5b2ee8">Operation request rejected</h2><p>${rejectionBody}</p><p>No website access or analytics changes were made.</p></div>`}).catch(()=>undefined);
    await logAuditAction({ actorId:String(user._id), method:"POST", path:"/api/founder/operations/confirm" });
    return NextResponse.json({status:"rejected",redirectTo:getAdminBasePath()+"/messages"});
  }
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
  const initiator = await User.findById(operation.createdBy).select("name email").lean();
  const approvalBody = `Your ${operation.kind.replace(/_/g," ")} request was approved. ${operation.executeAt.getTime()<=Date.now()?"The operation has been executed.":"It is scheduled for "+operation.executeAt.toLocaleString("en-GB",{timeZone:"Africa/Lagos"})+" (Africa/Lagos)."}`;
  await notifyUser(operation.createdBy, { category:"system", title:"Founder approved your operation request", body:approvalBody, href:getAdminBasePath()+"/founder-operations", actionLabel:"View operation", priority:"high", sourceType:"ScheduledOperation", sourceId:String(operation._id) }).catch(()=>undefined);
  if (initiator?.email) void sendNotificationEmail({toEmail:initiator.email,toName:initiator.name,subject:"TGO DevStudio operation request approved",htmlContent:`<div style="font-family:Arial,sans-serif;max-width:620px;margin:auto;padding:28px;color:#172033"><h2 style="color:#5b2ee8">Operation request approved</h2><p>${approvalBody}</p><p><a href="${new URL(getAdminBasePath()+"/founder-operations",getPublicSiteUrl()).toString()}" style="display:inline-block;background:#5b2ee8;color:white;padding:12px 18px;border-radius:8px;text-decoration:none">View operation</a></p></div>`}).catch(()=>undefined);
  await logAuditAction({ actorId: String(user._id), method: "POST", path: "/api/founder/operations/confirm" });
  if (operation.executeAt.getTime() <= Date.now()) {
    const result = await processDueOperation(operation.operationKey);
    const redirectTo = operation.kind === "analytics_rollover" ? getAdminBasePath() + "/analytics/data-management" : operation.kind === "account_deletion" ? getAdminBasePath() + "/account-management" : getAdminBasePath() + "/website-access";
    return NextResponse.json({ status: "executed", operationKey: operation.operationKey, result, redirectTo });
  }
  void notifyFounders({ category: "system", title: "Scheduled operation confirmed", body: `${operation.kind.replace(/_/g," ")} is confirmed for ${operation.executeAt.toLocaleString("en-GB",{timeZone:"Africa/Lagos"})} (Africa/Lagos).`, href: operation.kind === "analytics_rollover" ? getAdminBasePath() + "/analytics/data-management" : getAdminBasePath() + "/founder-operations", actionLabel: "View schedule", priority: "normal", sourceType: "ScheduledOperation", sourceId: String(operation._id) }).catch(() => undefined);
  return NextResponse.json({ status: "scheduled", operationKey: operation.operationKey, executeAt: operation.executeAt.toISOString(), redirectTo: operation.kind === "analytics_rollover" ? getAdminBasePath() + "/analytics/data-management" : getAdminBasePath() + "/founder-operations" });
}
