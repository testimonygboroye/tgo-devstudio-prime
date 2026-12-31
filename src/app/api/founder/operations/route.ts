import { randomBytes, createHash, randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { getAuthenticatedSession, type AuthenticatedSession } from "@/lib/auth/session";
import { unauthorizedResponse, forbiddenResponse } from "@/lib/auth/authorize";
import { verifyPassword } from "@/lib/auth/passwords";
import { sendNotificationEmail } from "@/lib/email/sendEmail";
import { logAuditAction } from "@/lib/audit/logAction";
import { notifyFounders, notifyUser } from "@/lib/platform/notifications";
import { getAdminBasePath } from "@/lib/adminPath";
import { getPublicSiteUrl } from "@/lib/site-url";
import ScheduledOperation, { type ScheduledOperationKind } from "@/models/ScheduledOperation";
import User from "@/models/User";
import Role from "@/models/Role";

export const dynamic = "force-dynamic";
const permissionByKind: Record<string,string> = {
  analytics_rollover: "founder.analytics.rollover",
  site_lock: "founder.website.access.manage",
  site_unlock: "founder.website.access.manage",
  account_deletion: "founder.accounts.delete",
};
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

function requiredPhrase(kind: string) {
  return ({ analytics_rollover: "CONFIRM ANALYTICS ROLLOVER", site_lock: "CONFIRM WEBSITE LOCK", site_unlock: "CONFIRM WEBSITE UNLOCK" } as Record<string,string>)[kind] || "CONFIRM ACCOUNT DELETION";
}
function canManageKind(session: AuthenticatedSession, kind: string, executeAt?: Date, createdAt?: Date) {
  if (session?.role?.isFounderRole || session?.role?.featurePermissions?.includes("founder.operations.manage")) return true;
  if (kind === "analytics_rollover" && (session?.role?.featurePermissions?.includes("founder.analytics.rollover") || session?.role?.featurePermissions?.includes("founder.analytics.archive"))) return true;
  const permissions: string[] = session?.role?.featurePermissions || [];
  if (kind === "site_lock" || kind === "site_unlock") {
    return permissions.includes("founder.website.access.manage") || (Boolean(executeAt && executeAt.getTime() > (createdAt?.getTime() ?? Date.now())) && permissions.includes("founder.website.access.schedule"));
  }
  return permissions.includes(permissionByKind[kind]);
}
function parseExecutionTime(value: unknown) {
  const date = new Date(String(value || ""));
  if (Number.isNaN(date.getTime()) || date.getTime() < Date.now() - 30_000) return null;
  return date;
}
async function sendConfirmation(email: string, name: string, kind: string, operationKey: string, token: string, executeAt: Date) {
  // Never trust the internal request origin here: reverse proxies can expose
  // localhost to Next.js even when the visitor is on the public Render domain.
  const confirmUrl = new URL(getAdminBasePath() + "/founder-confirmation", getPublicSiteUrl());
  confirmUrl.searchParams.set("operation", operationKey);
  confirmUrl.searchParams.set("token", token);
  return sendNotificationEmail({
    toEmail: email,
    toName: name,
    subject: "Confirm a sensitive TGO DevStudio operation",
    htmlContent: `<p>A sensitive operation was requested for your TGO DevStudio account.</p><p>Operation: <strong>${kind.replace(/_/g," ")}</strong></p><p>Scheduled time: <strong>${executeAt.toLocaleString("en-GB",{timeZone:"Africa/Lagos"})} (Africa/Lagos)</strong></p><p>This link expires in 20 minutes, is single-use and is tied to this exact operation.</p><p><a href="${confirmUrl.toString()}">Review and confirm operation</a></p><p>Your password is never included in this email. If you did not request this, ignore the email and cancel the operation in Scheduled Operations.</p>`,
  });
}

export async function GET(request: NextRequest) {
  const session = await getAuthenticatedSession(request);
  if (!session) return unauthorizedResponse();
  const hasAnyPermission = [...Object.values(permissionByKind), "founder.analytics.archive", "founder.website.access.schedule"].some((permission) => session.role.featurePermissions?.includes(permission));
  if (!session.role.isFounderRole && !session.role.featurePermissions?.includes("founder.operations.manage") && !hasAnyPermission) return forbiddenResponse("Founder operations access required.");
  await connectToDatabase();
  const requestedKind = request.nextUrl.searchParams.get("kind");
  const validKinds = ["analytics_rollover", "site_lock", "site_unlock", "account_deletion", "website_access"];
  if (requestedKind && !validKinds.includes(requestedKind)) return NextResponse.json({ error: "Unsupported operation filter." }, { status: 400 });
  const operationQuery = requestedKind === "website_access"
    ? ScheduledOperation.find({ $or: [{ kind: "site_lock" }, { kind: "site_unlock" }] })
    : ScheduledOperation.find(requestedKind ? { kind: requestedKind as ScheduledOperationKind } : {});
  const records = await operationQuery.sort({ executeAt: 1 }).select("-confirmationTokenHash").limit(100).lean();
  const canViewAll = session.role.isFounderRole || session.role.featurePermissions?.includes("founder.operations.manage");
  const visibleRecords = records.filter((operation) => canViewAll || canManageKind(session, operation.kind, operation.executeAt, operation.createdAt));
  const creatorIds = [...new Set(visibleRecords.map((operation) => operation.createdBy))];
  const creators = await User.find({ _id: { $in: creatorIds } }).select("name email").lean();
  const creatorMap = new Map(creators.map((creator) => [String(creator._id), { name: creator.name, email: creator.email }]));
  const canViewDeletionDetails = canViewAll || session.role.featurePermissions?.includes("founder.accounts.delete") || session.role.isFounderRole;
  const operations = visibleRecords.map((operation) => {
    const payload = operation.kind === "account_deletion"
      ? { selectedCount: Array.isArray((operation.payload as Record<string, unknown>)?.userIds) ? ((operation.payload as Record<string, unknown>).userIds as unknown[]).length : 0 }
      : operation.payload;
    const result = operation.kind === "account_deletion" && !canViewDeletionDetails
      ? { requested: operation.result?.requested, deleted: operation.result?.deleted, protectedFounderAccounts: operation.result?.protectedFounderAccounts }
      : operation.result;
    return { ...operation, payload, result, initiator: creatorMap.get(operation.createdBy) || { name: "Deleted / unavailable account", email: "" } };
  });
  return NextResponse.json({ status: "ok", operations }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const session = await getAuthenticatedSession(request);
  if (!session) return unauthorizedResponse();
  const body = await request.json().catch(() => null);
  const kind = body?.kind as ScheduledOperationKind;
  if (!permissionByKind[kind]) return NextResponse.json({ error: "Unsupported operation." }, { status: 400 });
  const requestedTime = parseExecutionTime(body.executeAt);
  if (!requestedTime) return NextResponse.json({ error: "Choose a valid execution date and time." }, { status: 400 });
  if (!canManageKind(session, kind, requestedTime)) return forbiddenResponse("You have not been granted permission for this operation at the selected time.");
  const isFounder = Boolean(session.role?.isFounderRole);
  if (isFounder) {
    if (typeof body?.confirmationPhrase !== "string" || body.confirmationPhrase.trim().toUpperCase() !== requiredPhrase(kind)) return NextResponse.json({ error: "Enter the exact confirmation phrase: " + requiredPhrase(kind) }, { status: 400 });
  } else {
    // The active session and granted role permission authorise a request; only the Founder authenticates at approval.
  }
  const executeAt = requestedTime;
  if (kind === "account_deletion" && (!Array.isArray(body.payload?.userIds) || !body.payload.userIds.length)) return NextResponse.json({ error: "Select at least one account." }, { status: 400 });
  let lockKeyHash: string | undefined;
  let lockKey: string | undefined;
  if (kind === "site_lock") {
    if (body?.savedKeyConfirmed !== true || typeof body?.accessKey !== "string" || body.accessKey.length < 32) return NextResponse.json({ error: "Generate the new lock key, save it securely, and confirm that you have saved it before scheduling the lock." }, { status: 400 });
    lockKey = body.accessKey; lockKeyHash = hash(body.accessKey);
    if (typeof body?.accessKeyHash !== "string" || body.accessKeyHash !== lockKeyHash) return NextResponse.json({ error: "The staged lock key could not be verified. Generate a fresh key and try again." }, { status: 400 });
  }
  await connectToDatabase();
  const operationKey = randomUUID();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 20 * 60 * 1000);
  const safePayload = { ...(body.payload || {}), ...(lockKeyHash ? { accessKeyHash: lockKeyHash } : {}) };
  const operation = await ScheduledOperation.create({ operationKey, kind, status: isFounder ? "scheduled" : "pending_confirmation", executeAt, payload: safePayload, createdBy: String(session.user._id), ...(isFounder ? {} : { confirmationTokenHash: hash(token), confirmationExpiresAt: expiresAt }) });
  if (kind === "site_lock" && lockKey) {
    const founderRole = await Role.findOne({ isFounderRole: true }).select("_id").lean();
    const founder = founderRole ? await User.findOne({ role: founderRole._id, accountType: "staff", isBanned: { $ne: true } }).select("name email").lean() : null;
    if (!founder?.email) {
      await ScheduledOperation.updateOne({ _id: operation.id }, { $set: { status: "failed", lastError: "Founder recipient could not be resolved; lock key delivery was blocked." }, $unset: { confirmationTokenHash: 1 } });
      return NextResponse.json({ error: "The Founder account email could not be resolved. The lock was not scheduled." }, { status: 503 });
    }
    const recipients = new Map<string, string>(); recipients.set(session.user.email.toLowerCase(), session.user.name || session.user.email);
    if (founder?.email) recipients.set(founder.email.toLowerCase(), founder.name || founder.email);
    const htmlEscapes: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"' : "&quot;" };
    const safeKey = lockKey.replace(/[&<>"]/g, (ch: string) => htmlEscapes[ch] || ch);
    const details = "<p>A new website access key has been prepared for a " + (executeAt.getTime() <= Date.now() ? "immediate" : "scheduled") + " site lock.</p><p>Initiated by: <strong>" + (session.user.name || session.user.email).replace(/[&<>"]/g, "") + "</strong></p><p>Lock time: <strong>" + executeAt.toLocaleString("en-GB", { timeZone: "Africa/Lagos" }) + " (Africa/Lagos)</strong></p><p>Save this key securely. It becomes active when the lock executes; previous device authorizations will then be revoked.</p><p style='font-family:monospace;word-break:break-all;padding:16px;background:#f2f4f8'>" + safeKey + "</p><p>Never forward this message to unauthorized people.</p>";
    const deliveries = await Promise.all([...recipients.entries()].map(([email, name]) => sendNotificationEmail({ toEmail: email, toName: name, subject: "New TGO DevStudio website lock key", htmlContent: details })));
    if (deliveries.some((delivery) => !delivery.success)) {
      operation.lastError = "Lock-key email delivery failed: " + deliveries.filter((delivery) => !delivery.success).map((delivery) => delivery.error || "Unknown error").join("; ");
      await operation.save();
    }
    const keyMessage = `A new ${executeAt.getTime() <= Date.now() ? "immediate" : "scheduled"} website lock was requested by ${session.user.name || session.user.email}. Lock key: ${lockKey}. Save it securely. The key activates when the lock executes.`;
    if (!isFounder) void notifyUser(session.user._id, { category:"system", title:"Website lock key generated", body:keyMessage, href:getAdminBasePath()+"/website-access", actionLabel:"View website access", priority:"high", requiresAction:true, sourceType:"ScheduledOperation", sourceId:String(operation.id) }).catch(()=>undefined);
    void notifyFounders({ category:"system", title:"Website lock key generated", body:keyMessage, href:getAdminBasePath()+"/website-access", actionLabel:"View website access", priority:"high", requiresAction:true, sourceType:"ScheduledOperation", sourceId:String(operation.id) }).catch(()=>undefined);
  }
  if (isFounder) {
    await logAuditAction({ actorId: String(session.user._id), method: "POST", path: "/api/founder/operations" });
    void notifyFounders({ category: "system", title: "Founder operation created", body: `${kind.replace(/_/g," ")} ${executeAt.getTime() <= Date.now() ? "was started immediately" : "was scheduled for " + executeAt.toLocaleString("en-GB",{timeZone:"Africa/Lagos"})}. Email notifications are best-effort and do not block execution.`, href: `${getAdminBasePath()}/founder-operations`, actionLabel: "View operation", priority: "high", sourceType: "ScheduledOperation", sourceId: String(operation.id) }).catch(() => undefined);
    if (kind === "site_lock" && lockKey) {
      const founderEmail = session.user.email;
      const safeKey = lockKey.replace(/[&<>"]/g, (ch: string) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" }[ch] || ch));
      void sendNotificationEmail({ toEmail: founderEmail, toName: session.user.name, subject: "TGO DevStudio website lock key", htmlContent: `<p>Your website lock key was generated. Save it securely.</p><p style="font-family:monospace;word-break:break-all">${safeKey}</p>` }).catch(() => undefined);
    }
    if (executeAt.getTime() <= Date.now()) {
      const { processDueOperation } = await import("@/lib/operations/runner");
      try {
        const result = await processDueOperation(operationKey);
        return NextResponse.json({ status: "executed", operationKey, result, notificationStatus: "best_effort" }, { status: 201 });
      } catch (error) {
        console.error("Immediate founder operation execution failed:", error);
        return NextResponse.json({
          status: "failed",
          operationKey,
          error: "The operation was created but execution failed. Check the operation record and server logs before retrying.",
        }, { status: 500, headers: { "Cache-Control": "no-store" } });
      }
    }
    return NextResponse.json({ status: "scheduled", operationKey, executeAt: executeAt.toISOString(), notificationStatus: "best_effort" }, { status: 201 });
  }
  const founderRole = await Role.findOne({ isFounderRole: true }).select("_id").lean();
  const founder = founderRole ? await User.findOne({ role: founderRole._id, accountType: "staff", isBanned: { $ne: true } }).select("name email").lean() : null;
  const mail = founder?.email ? await sendConfirmation(founder.email, founder.name || "Founder", kind, operationKey, token, executeAt) : { success: false, error: "Founder account email could not be resolved." };
  if (!mail.success) {
    operation.lastError = "Founder approval email failed: " + (mail.error || "Unknown email error");
    await operation.save();
  }
  await logAuditAction({ actorId: String(session.user._id), method: "POST", path: "/api/founder/operations" });
  const founderConfirmationHref = `${getAdminBasePath()}/founder-confirmation?operation=${encodeURIComponent(operationKey)}&token=${encodeURIComponent(token)}`;
  void notifyFounders({ category: "system", title: "Founder approval required", body: `${kind.replace(/_/g," ")} was requested by ${session.user.name || session.user.email} for ${executeAt.toLocaleString("en-GB",{timeZone:"Africa/Lagos"})} (Africa/Lagos). Open this notification to authenticate and approve or reject the request.`, href: founderConfirmationHref, actionLabel: "Review and decide", priority: "high", sourceType: "ScheduledOperation", sourceId: String(operation.id) }).catch(() => undefined);
  return NextResponse.json({ status: "pending_founder_approval", operationKey, confirmationExpiresAt: expiresAt.toISOString(), notificationStatus: mail.success ? "sent" : "failed", notificationError: mail.success ? undefined : mail.error }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const session = await getAuthenticatedSession(request);
  if (!session) return unauthorizedResponse();
  const body = await request.json().catch(() => null);
  if (typeof body?.operationKey !== "string") return NextResponse.json({ error: "Operation key required." }, { status: 400 });
  await connectToDatabase();
  const operation = await ScheduledOperation.findOne({ operationKey: body.operationKey, status: { $in: ["scheduled","pending_confirmation"] } }).select("+confirmationTokenHash");
  if (!operation) return NextResponse.json({ error: "Only pending or scheduled operations can be edited." }, { status: 409 });
  const executeAt = parseExecutionTime(body.executeAt);
  if (!executeAt) return NextResponse.json({ error: "Choose a valid future execution date and time." }, { status: 400 });
  if (!canManageKind(session, operation.kind, executeAt)) return forbiddenResponse("You do not have permission to edit this operation at the selected time.");
  if (typeof body?.email !== "string" || body.email.trim().toLowerCase() !== session.user.email.toLowerCase() || typeof body?.password !== "string") return NextResponse.json({ error: "Enter the authorized account email and password." }, { status: 400 });
  if (!(await verifyPassword(body.password, session.user.passwordHash))) return NextResponse.json({ error: "Password verification failed." }, { status: 403 });
  if (operation.kind === "site_lock") {
    if (operation.createdBy !== String(session.user._id)) return forbiddenResponse("Only the original lock initiator can edit this schedule because the new access key was delivered to that operator and the Founder.");
    const founderRole = await Role.findOne({ isFounderRole: true }).select("_id").lean();
    const founder = founderRole ? await User.findOne({ role: founderRole._id, accountType: "staff", isBanned: { $ne: true } }).select("name email").lean() : null;
    const originalInitiator = await User.findById(operation.createdBy).select("name email").lean();
    if (!founder?.email || !originalInitiator?.email) return NextResponse.json({ error: "The lock initiator or Founder recipient could not be resolved; the schedule was not changed." }, { status: 503 });
    const recipients = new Map<string, string>();
    recipients.set(originalInitiator.email.toLowerCase(), originalInitiator.name || originalInitiator.email);
    recipients.set(founder.email.toLowerCase(), founder.name || founder.email);
    const updateHtml = "<p>The scheduled TGO DevStudio website lock time has been changed.</p><p>New execution time: <strong>" + executeAt.toLocaleString("en-GB", { timeZone: "Africa/Lagos" }) + " (Africa/Lagos)</strong></p><p>The previously delivered lock key remains associated with this operation. No new key was generated.</p>";
    const deliveries = await Promise.all([...recipients.entries()].map(([email, name]) => sendNotificationEmail({ toEmail: email, toName: name, subject: "TGO DevStudio website lock schedule updated", htmlContent: updateHtml })));
    if (deliveries.some((delivery) => !delivery.success)) return NextResponse.json({ error: "Updated schedule notification could not be delivered to every required recipient; the schedule was not changed.", detail: deliveries.filter((delivery) => !delivery.success).map((delivery) => delivery.error) }, { status: 503 });
  }
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 20 * 60 * 1000);
  operation.status = "pending_confirmation";
  if (operation.kind !== "site_lock") operation.createdBy = String(session.user._id);
  operation.executeAt = executeAt;
  operation.confirmationTokenHash = hash(token);
  operation.confirmationExpiresAt = expiresAt;
  operation.confirmationUsedAt = undefined;
  operation.confirmedAt = undefined;
  operation.lastError = undefined;
  await operation.save();
  const mail = await sendConfirmation(session.user.email, session.user.name, operation.kind, operation.operationKey, token, executeAt);
  if (!mail.success) {
    operation.status = "failed";
    operation.confirmationTokenHash = undefined;
    operation.lastError = "Updated confirmation email could not be delivered.";
    await operation.save();
    return NextResponse.json({ error: "The new confirmation email could not be sent. The old confirmation link has been invalidated and this operation was stopped.", detail: mail.error }, { status: 503 });
  }
  await logAuditAction({ actorId: String(session.user._id), method: "PATCH", path: "/api/founder/operations" });
  return NextResponse.json({ status: "confirmation_sent", operationKey: operation.operationKey, confirmationExpiresAt: expiresAt.toISOString() });
}

export async function DELETE(request: NextRequest) {
  const session = await getAuthenticatedSession(request);
  if (!session) return unauthorizedResponse();
  const { operationKey } = await request.json().catch(() => ({}));
  if (typeof operationKey !== "string") return NextResponse.json({ error: "Operation key required." }, { status: 400 });
  await connectToDatabase();
  const operation = await ScheduledOperation.findOne({ operationKey, status: { $in: ["pending_confirmation","scheduled"] } });
  if (!operation) return NextResponse.json({ error: "Operation cannot be cancelled because it is no longer pending." }, { status: 409 });
  const isScheduledSiteChange = (operation.kind === "site_lock" || operation.kind === "site_unlock") && operation.executeAt.getTime() > operation.createdAt.getTime() && session.role.featurePermissions?.includes("founder.website.access.schedule");
  if (!canManageKind(session, operation.kind, operation.executeAt, operation.createdAt) && !isScheduledSiteChange && !session.role.featurePermissions?.includes("founder.operations.manage") && !session.role.isFounderRole) return forbiddenResponse("You do not have permission to cancel this operation.");
  operation.status = "cancelled";
  operation.cancelledAt = new Date();
  operation.confirmationTokenHash = undefined;
  await operation.save();
  await logAuditAction({ actorId: String(session.user._id), method: "DELETE", path: "/api/founder/operations" });
  void notifyFounders({ category: "system", title: "Scheduled operation cancelled", body: `${operation.kind.replace(/_/g," ")} was cancelled.`, href: `${getAdminBasePath()}/founder-operations`, actionLabel: "View operations", priority: "normal", sourceType: "ScheduledOperation", sourceId: String(operation.id) }).catch(() => undefined);
  return NextResponse.json({ status: "cancelled" });
}
