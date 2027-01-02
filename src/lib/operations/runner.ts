import mongoose from "mongoose";
import { Types } from "mongoose";
import ScheduledOperation from "@/models/ScheduledOperation";
import WebsiteAccessControl from "@/models/WebsiteAccessControl";
import PrelaunchControl from "@/models/PrelaunchControl";
import User from "@/models/User";
import Workspace from "@/models/Workspace";
import WorkspaceMembership from "@/models/WorkspaceMembership";
import Message from "@/models/Message";
import PlatformNotification from "@/models/PlatformNotification";
import AccountDeletionArchive from "@/models/AccountDeletionArchive";
import ClientProfile from "@/models/ClientProfile";
import EmployeeProfile from "@/models/EmployeeProfile";
import BusinessMembership from "@/models/BusinessMembership";
import ClientEnquiry from "@/models/ClientEnquiry";
import SupportTicket from "@/models/SupportTicket";
import SalesLead from "@/models/SalesLead";
import RoleChangeRequest from "@/models/RoleChangeRequest";
import PushSubscription from "@/models/PushSubscription";
import UserWhatsAppConnection from "@/models/UserWhatsAppConnection";
import PasswordResetToken from "@/models/PasswordResetToken";
import TwoFactorDisableToken from "@/models/TwoFactorDisableToken";
import ClientEmailVerification from "@/models/ClientEmailVerification";
import ClientPhoneVerification from "@/models/ClientPhoneVerification";
import ClientRegistrationVerification from "@/models/ClientRegistrationVerification";
import BusinessOperation from "@/models/BusinessOperation";
import Role from "@/models/Role";
import { rolloverAnalytics } from "@/lib/analytics/periods";
import { logAuditAction } from "@/lib/audit/logAction";
import { notifyFounders } from "@/lib/platform/notifications";
import { getAdminBasePath } from "@/lib/adminPath";

const STALE_PROCESSING_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

export async function expireUnconfirmedOperations() {
  const now = new Date();
  const expired = await ScheduledOperation.find({
    status: "pending_confirmation",
    confirmationExpiresAt: { $lte: now },
  }).select("_id");
  if (!expired.length) return { expired: 0 };
  await ScheduledOperation.updateMany(
    { _id: { $in: expired.map((item) => item._id) }, status: "pending_confirmation" },
    { $set: { status: "expired", lastError: "Confirmation link expired before approval." }, $unset: { confirmationTokenHash: 1 } },
  );
  return { expired: expired.length };
}

export async function notifyUpcomingOperations() {
  const now = new Date();
  const horizon = new Date(now.getTime() + 60 * 60 * 1000);
  const upcoming = await ScheduledOperation.find({
    status: "scheduled",
    executeAt: { $gt: now, $lte: horizon },
    upcomingNotificationSentAt: { $exists: false },
  }).select("_id operationKey kind executeAt");
  let notified = 0;
  for (const item of upcoming) {
    const claimed = await ScheduledOperation.updateOne(
      { _id: item._id, status: "scheduled", upcomingNotificationSentAt: { $exists: false } },
      { $set: { upcomingNotificationSentAt: new Date() } },
    );
    if (!claimed.modifiedCount) continue;
    try {
      await notifyFounders({
        category: "system",
        title: "Scheduled operation is approaching",
        body: `${item.kind.replace(/_/g, " ")} is due at ${item.executeAt.toLocaleString("en-GB", { timeZone: "Africa/Lagos" })} (Africa/Lagos).`,
        href: `${getAdminBasePath()}/founder-operations`,
        actionLabel: "Review operation",
        priority: "high",
        sourceType: "ScheduledOperation",
        sourceId: String(item._id),
      });
      notified += 1;
    } catch {
      await ScheduledOperation.updateOne({ _id: item._id }, { $unset: { upcomingNotificationSentAt: 1 } });
    }
  }
  return { notified };
}

export async function processDueOperation(operationKey?: string) {
  const now = new Date();
  const eligible = operationKey
    ? { operationKey, status: "scheduled" }
    : {
        executeAt: { $lte: now },
        $or: [
          { status: "scheduled" },
          { status: "processing", processingStartedAt: { $lt: new Date(now.getTime() - STALE_PROCESSING_MS) } },
        ],
      };
  const operation = await ScheduledOperation.findOneAndUpdate(
    eligible as never,
    { $set: { status: "processing", processingStartedAt: now }, $inc: { attempts: 1 } },
    { sort: { executeAt: 1 }, new: true },
  );
  if (!operation) return { processed: 0 };

  try {
    const creator = await User.findById(operation.createdBy).populate("role");
    const role = creator?.role as unknown as { isFounderRole?: boolean; featurePermissions?: string[] } | undefined;
    const schedulePermission = (operation.kind === "site_lock" || operation.kind === "site_unlock") && operation.executeAt.getTime() > operation.createdAt.getTime();
    const requiredPermission: Record<string,string> = { analytics_rollover: "founder.analytics.rollover", site_lock: "founder.website.access.manage", site_unlock: "founder.website.access.manage", account_deletion: "founder.accounts.delete" };
    const permissionValid = Boolean(creator && !creator.isBanned && (role?.isFounderRole || role?.featurePermissions?.includes("founder.operations.manage") || role?.featurePermissions?.includes(requiredPermission[operation.kind]) || (operation.kind === "analytics_rollover" && role?.featurePermissions?.includes("founder.analytics.archive")) || (schedulePermission && role?.featurePermissions?.includes("founder.website.access.schedule"))));
    if (!permissionValid) throw new Error("The initiating account is no longer active or no longer has permission for this operation.");

    let result: Record<string, unknown> = {};
    let completionCommitted = false;
    let committedAt: Date | undefined;
    if (operation.kind === "analytics_rollover") {
      const isImmediate = operation.executeAt.getTime() <= operation.createdAt.getTime();
      result = await rolloverAnalytics(operation.createdBy, isImmediate ? "manual" : "scheduled", operation.operationKey) as Record<string, unknown>;
    } else if (operation.kind === "site_lock" || operation.kind === "site_unlock") {
      if (operation.kind === "site_lock") {
        const accessKeyHash = (operation.payload as Record<string, unknown>)?.accessKeyHash;
        if (typeof accessKeyHash !== "string" || !/^[a-f0-9]{64}$/i.test(accessKeyHash)) {
          throw new Error("The confirmed lock key is missing or invalid; the website was not locked.");
        }
        // Rotate the shared key and increment the grant version before activating
        // the lock. Every previously issued device cookie becomes invalid,
        // including the device that initiated this operation.
        await PrelaunchControl.findOneAndUpdate(
          {},
          { $set: { accessKeyHash, enabled: true }, $inc: { deviceAccessVersion: 1 } },
          { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true },
        );
      }
      const access = await WebsiteAccessControl.findOneAndUpdate(
        { key: "global" },
        { $set: { mode: operation.kind === "site_lock" ? "locked" : "unlocked", changedAt: now, changedBy: operation.createdBy, operationId: operation.operationKey } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      ).lean();
      result = { mode: access?.mode, changedAt: now.toISOString(), deviceGrantsRevoked: operation.kind === "site_lock" };
    } else if (operation.kind === "account_deletion") {
      const payload = operation.payload as Record<string, unknown>;
      const rawIds = Array.isArray(payload.userIds) ? payload.userIds : [];
      const ids = [...new Set(rawIds.filter((id): id is string => typeof id === "string" && Types.ObjectId.isValid(id)))];
      if (!ids.length) throw new Error("No valid account IDs were selected.");
      const founderRole = await Role.findOne({ isFounderRole: true }).select("_id").lean();
      if (!founderRole?._id) throw new Error("Founder role could not be resolved; account deletion was blocked.");
      const protectedIds = await User.find({ _id: { $in: ids }, role: founderRole._id }).distinct("_id");
      const deletableIds = ids.filter((id) => !protectedIds.some((protectedId) => String(protectedId) === id));
      if (!deletableIds.length) throw new Error("The selected accounts contain no deletable accounts. Founder accounts are protected.");
      const session = await mongoose.startSession();
      let deletedCount = 0;
      let deletedAccountIds: string[] = [];
      try {
        await session.withTransaction(async () => {
          const existingAccounts = await User.find({ _id: { $in: deletableIds }, role: { $ne: founderRole._id } }).select("_id name email accountType role createdAt").session(session).lean();
          deletedAccountIds = existingAccounts.map((account) => String(account._id));
          const deletingIds = existingAccounts.map((account) => account._id);
          const relationshipSummary = { workspaceMemberships: await WorkspaceMembership.countDocuments({ userId: { $in: deletingIds } }).session(session), ownedWorkspaces: await Workspace.countDocuments({ ownerId: { $in: deletingIds } }).session(session), messages: await Message.countDocuments({ recipient: { $in: deletingIds } }).session(session), notifications: await PlatformNotification.countDocuments({ recipientId: { $in: deletingIds } }).session(session) };
          if (existingAccounts.length) await AccountDeletionArchive.create(existingAccounts.map((account) => ({ originalUserId: account._id, name: account.name, email: account.email, accountType: account.accountType || "staff", roleId: account.role, originalCreatedAt: account.createdAt instanceof Date && !Number.isNaN(account.createdAt.getTime()) ? account.createdAt : (operation.createdAt instanceof Date ? operation.createdAt : new Date()), deletedAt: new Date(), deletedBy: String(operation.createdBy), relationshipSummary })), { session, ordered: true });
          await WorkspaceMembership.updateMany({ userId: { $in: deletingIds } }, { $set: { status: "removed" } }, { session });
          await WorkspaceMembership.updateMany({ invitedBy: { $in: deletingIds } }, { $unset: { invitedBy: 1 } }, { session });
          await ClientProfile.updateMany({ userId: { $in: deletingIds } }, { $set: { lifecycle: "inactive" }, $unset: { assignedTo: 1 } }, { session });
          await ClientProfile.updateMany({ assignedTo: { $in: deletingIds } }, { $unset: { assignedTo: 1 } }, { session });
          await EmployeeProfile.updateMany({ userId: { $in: deletingIds } }, { $set: { employmentStatus: "terminated", endDate: new Date() }, $unset: { managerId: 1 } }, { session });
          await EmployeeProfile.updateMany({ managerId: { $in: deletingIds } }, { $unset: { managerId: 1 } }, { session });
          const ownedWorkspaces = await Workspace.find({ ownerId: { $in: deletingIds }, status: "active" }).session(session);
          for (const workspace of ownedWorkspaces) { const replacement = await WorkspaceMembership.findOne({ workspaceId: workspace._id, userId: { $nin: deletingIds }, memberType: "human", status: "active", role: { $in: ["owner", "admin", "manager"] } }).sort({ role: 1, joinedAt: 1 }).session(session).lean(); if (replacement?.userId) workspace.ownerId = replacement.userId; else workspace.status = "archived"; await workspace.save({ session }); }
          await Message.deleteMany({ recipient: { $in: deletingIds } }, { session });
          await PlatformNotification.deleteMany({ recipientId: { $in: deletingIds } }, { session });
          await BusinessMembership.deleteMany({ userId: { $in: deletingIds } }, { session });
          await ClientEnquiry.updateMany({ $or: [{ assignedTo: { $in: deletingIds } }, { respondedBy: { $in: deletingIds } }] }, { $unset: { assignedTo: 1, respondedBy: 1 } }, { session });
          await SupportTicket.updateMany({ assignedTo: { $in: deletingIds } }, { $unset: { assignedTo: 1 } }, { session });
          await SalesLead.updateMany({ assignedTo: { $in: deletingIds } }, { $unset: { assignedTo: 1 } }, { session });
          await RoleChangeRequest.updateMany({ user: { $in: deletingIds }, status: "pending" }, { $set: { status: "rejected", decidedAt: new Date() } }, { session });
          await RoleChangeRequest.updateMany({ requestedBy: { $in: deletingIds }, status: "pending" }, { $set: { status: "rejected", decidedAt: new Date() } }, { session });
          await PushSubscription.deleteMany({ userId: { $in: deletingIds } }, { session });
          await UserWhatsAppConnection.updateMany({ userId: { $in: deletingIds } }, { $set: { status: "disconnected" }, $unset: { credentialsCiphertext: 1 } }, { session });
          await PasswordResetToken.deleteMany({ user: { $in: deletingIds } }, { session });
          await TwoFactorDisableToken.deleteMany({ user: { $in: deletingIds } }, { session });
          await ClientEmailVerification.deleteMany({ userId: { $in: deletingIds } }, { session });
          await ClientPhoneVerification.deleteMany({ userId: { $in: deletingIds } }, { session });
          await ClientRegistrationVerification.deleteMany({ email: { $in: existingAccounts.map((account) => account.email.toLowerCase()) } }, { session });
          await BusinessOperation.updateMany({ ownerId: { $in: deletingIds } }, { $unset: { ownerId: 1 } }, { session });
          await User.updateMany({ _id: { $in: deletedAccountIds }, role: { $ne: founderRole._id } }, { $inc: { refreshTokenVersion: 1 } }, { session });
          const deleted = await User.deleteMany({ _id: { $in: deletedAccountIds }, role: { $ne: founderRole._id } }, { session });
          deletedCount = deleted.deletedCount || 0;
          const deletionResult = { requested: ids.length, deleted: deletedCount, deletedAccountIds, protectedFounderAccounts: protectedIds.length, preservedFinancialAndAuditRecords: true };
          committedAt = new Date();
          const completedOperation = await ScheduledOperation.updateOne(
            { _id: operation.id, status: "processing" },
            { $set: { status: "completed", completedAt: committedAt, result: deletionResult }, $unset: { lastError: 1 } },
            { session },
          );
          if (!completedOperation.modifiedCount) throw new Error("Could not atomically record the account deletion outcome.");
          result = deletionResult;
          completionCommitted = true;
        });
      } finally {
        await session.endSession();
      }
      result = { requested: ids.length, deleted: deletedCount, deletedAccountIds, protectedFounderAccounts: protectedIds.length, preservedFinancialAndAuditRecords: true };
    }

    operation.status = "completed";
    operation.completedAt = committedAt || new Date();
    operation.result = result;
    operation.lastError = undefined;
    if (!completionCommitted) await operation.save();
    await logAuditAction({ actorId: operation.createdBy, method: "POST", path: `/api/founder/operations/${operation.kind}` });
    void notifyFounders({
      category: "system",
      title: "Scheduled operation completed",
      body: `${operation.kind.replace(/_/g, " ")} completed successfully.`,
      href: `${getAdminBasePath()}/founder-operations`,
      actionLabel: "View operations",
      priority: "normal",
      sourceType: "ScheduledOperation",
      sourceId: String(operation.id),
    }).catch(() => undefined);
    return { processed: 1, operationKey: operation.operationKey, status: "completed", result };
  } catch (error) {
    const persisted = await ScheduledOperation.findById(operation.id).lean();
    if (persisted?.status === "completed") {
      return { processed: 1, operationKey: operation.operationKey, status: "completed", result: persisted.result || {} };
    }
    const message = error instanceof Error ? error.message.slice(0, 1000) : "Operation failed.";
    operation.lastError = message;
    await logAuditAction({ actorId: operation.createdBy, method: "POST", path: `/api/founder/operations/${operation.kind}/failed` });
    void notifyFounders({ category: "system", title: "Scheduled operation failed", body: `${operation.kind.replace(/_/g, " ")} did not complete successfully: ${message}`, href: `${getAdminBasePath()}/founder-operations`, actionLabel: "Review failure", priority: "high", sourceType: "ScheduledOperation", sourceId: String(operation.id) }).catch(() => undefined);
    if (message.includes("no longer active or no longer has permission")) {
      operation.status = "cancelled";
      operation.cancelledAt = new Date();
      operation.confirmationTokenHash = undefined;
    } else if (Number(operation.attempts || 0) < MAX_ATTEMPTS) {
      operation.status = "scheduled";
      operation.executeAt = new Date(Date.now() + Math.min(15, Number(operation.attempts || 1) * 2) * 60 * 1000);
    } else {
      operation.status = "failed";
    }
    await operation.save();
    throw error;
  }
}


/** Drain all due operations in one scheduler invocation without allowing one
 * failed operation to prevent unrelated due operations from being processed. */
export async function processDueOperations(limit = 25) {
  const processed: Array<{ operationKey?: string; status?: string; error?: string }> = [];
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  for (let index = 0; index < safeLimit; index += 1) {
    try {
      const result = await processDueOperation();
      if (!result.processed) break;
      processed.push({ operationKey: result.operationKey, status: result.status });
    } catch (error) {
      processed.push({ status: "failed_or_rescheduled", error: error instanceof Error ? error.message : "Operation failed." });
      // processDueOperation releases/requeues or marks the failed item before throwing.
      // Continue so other due operations are not blocked behind it.
    }
  }
  return {
    processed: processed.length,
    completed: processed.filter((item) => item.status === "completed").length,
    failures: processed.filter((item) => item.status === "failed_or_rescheduled").length,
    operations: processed,
  };
}
