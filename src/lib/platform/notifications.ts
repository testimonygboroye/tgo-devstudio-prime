import { connectToDatabase } from "@/lib/db";
import PlatformNotification from "@/models/PlatformNotification";
import type { Types } from "mongoose";
import { sanitizePlatformMetadata } from "@/platform/audit/sanitize";
import User from "@/models/User";
import Role from "@/models/Role";
import { sendAdminPush } from "@/lib/push/server";
import { resolveNotificationCategory, resolveNotificationPermissionKey } from "./notification-category";

export interface CreatePlatformNotificationInput {
  recipientId: string | Types.ObjectId;
  category: string;
  title: string;
  body: string;
  href?: string;
  actionLabel?: string;
  priority?: "low" | "normal" | "high" | "urgent";
  requiresAction?: boolean;
  dedupeKey?: string;
  sourceType?: string;
  sourceId?: string;
  metadata?: Record<string, unknown>;
}

const NOTIFICATION_PERMISSION_BY_CATEGORY: Record<string, string> = {
  "recruitment-application": "jobApplications",
  applications: "jobApplications",
  "consultation-request": "consultations",
  "project-change-request": "projectChanges",
  "client-project-review": "reviews",
  "testimonial-review": "reviews",
  reviews: "reviews",
  "customer-support": "customerSupport",
  "customer-support-reply": "customerSupport",
  "customer-support-status": "customerSupport",
  "support-assignment": "customerSupport",
  "support-escalation": "customerSupport",
  "customer-enquiry": "contactSubmissions",
  contact: "contactSubmissions",
  "ai-task-completed": "aiWorkforce",
  "ai-task-failed": "aiWorkforce",
  "ai-task-retry": "aiWorkforce",
  "ai-approval": "aiWorkforce",
  "project-deliverable": "projects",
  "project-milestone": "projects",
  "project-status": "projects",
  "project-task": "projects",
  "project-created": "projects",
  "project-assignment": "projects",
  "proposal-issued": "commercial",
  "quote-issued": "commercial",
  "contract-issued": "commercial",
  "client-project-request": "commercial",
  "order-created": "commercial",
  "invoice-issued": "finance",
  "payment-failed": "finance",
  "payment-confirmed": "finance",
  "payment-received": "finance",
  analytics: "analytics",
  "ai-provider-failure": "aiWorkforce",
  "refund-failed": "finance",
  "refund-processed": "finance",
};

type NotificationRecipientContext = Pick<CreatePlatformNotificationInput, "category" | "title" | "sourceType" | "href" | "metadata">;

async function roleRecipients(input: NotificationRecipientContext) {
  await connectToDatabase();
  const permissionKey = resolveNotificationPermissionKey(input, NOTIFICATION_PERMISSION_BY_CATEGORY);
  const roleFilter: Record<string, unknown> = permissionKey
    ? { $or: [{ isFounderRole: true }, { [`contentPermissions.${permissionKey}.viewAnalytics`]: true }] }
    : { isFounderRole: true };
  const roles = await Role.find(roleFilter).select("_id isFounderRole").lean();
  if (!roles.length) return [];
  const roleById = new Map(roles.map((role) => [String(role._id), Boolean(role.isFounderRole)]));
  const users = await User.find({ role: { $in: roles.map((role) => role._id) }, accountType: "staff", isBanned: false }).select("_id role").lean();
  return users.map((user) => ({ id: String(user._id), isFounder: roleById.get(String(user.role)) === true }));
}

const NOTIFICATION_COPY: Record<string, { title: string; body: string }> = {
  "recruitment-application": { title: "New job application received", body: "A candidate submitted a job application. Open Recruitment to review the application securely." },
  applications: { title: "New job application received", body: "A candidate submitted a job application. Open Recruitment to review the application securely." },
  "consultation-request": { title: "New consultation request received", body: "A prospective client requested a consultation. Open Client Enquiries to review and respond." },
  "project-change-request": { title: "Client submitted a project change request", body: "A client submitted a change request for an active project. Open the project workspace to review its impact and approval path." },
  "client-project-review": { title: "Client submitted project feedback", body: "A client submitted feedback about a project. Open the project workspace to review it." },
  "testimonial-review": { title: "Client submitted a testimonial for review", body: "A client submitted a testimonial. Review it before any public use." },
  reviews: { title: "Client feedback received", body: "New client feedback was submitted. Open the review area to assess and respond." },
  "support-assignment": { title: "Support case assigned", body: "A support case was assigned to a team member. Open Support to review ownership and response status." },
  "customer-enquiry": { title: "New customer enquiry received", body: "A prospective client sent an enquiry. Open Client Enquiries to review and respond." },
  contact: { title: "New website contact message received", body: "A visitor submitted a contact message. Open Client Enquiries to review and respond." },
  "project-assignment": { title: "Project assigned to a team member", body: "A project responsibility was assigned. Open the project workspace to review ownership and next steps." },
  analytics: { title: "Platform analytics activity available", body: "An analytics update is available. Open the analytics area to review the report and its reporting period." },
  "client-project-request": { title: "New client project request received", body: "A client submitted a new project request. Open the request to review its scope and prepare the next steps." },
  "customer-support": { title: "New client support message received", body: "A client sent a support message. Open the conversation to review and respond." },
  "customer-support-reply": { title: "Client support conversation updated", body: "A new reply was added to a client support conversation. Open the conversation to review it." },
  "customer-support-status": { title: "Client support case status changed", body: "A client support case has a status update. Open the case to review the latest activity." },
  "support-escalation": { title: "Client support case escalated", body: "A support case was escalated and requires attention. Open the case to review the next action." },
  "ai-task-completed": { title: "AI employee completed an assigned task", body: "An AI workforce task has finished. Review the completion report and its audit record." },
  "ai-task-failed": { title: "AI employee task needs attention", body: "An AI workforce task did not complete successfully. Review the task report and diagnostic details." },
  "ai-approval": { title: "AI work is awaiting your approval", body: "An AI employee submitted work for human review. Open the approval queue to inspect it before authorising execution." },
  "ai-provider-failure": { title: "AI service connection needs attention", body: "An AI provider request failed. Review provider health and connection diagnostics in AI Workforce." },
  "notification-test": { title: "TGO DevStudio · Test alert", body: "This is a test alert from TGO DevStudio Prime. Your device can receive TGO notifications. If you see this while the app is closed, background push delivery is working." },
  "push": { title: "Notification delivery settings updated", body: "The notification delivery configuration was changed. Open Notification Settings to review the current device and delivery status." },
  "project-deliverable": { title: "Project deliverable submitted", body: "A project deliverable was submitted for review. Open the project workspace to inspect its status." },
  "project-milestone": { title: "Project milestone updated", body: "A project milestone has changed. Open the project workspace to review delivery progress." },
  "project-status": { title: "Project status updated", body: "A project status changed. Open the project workspace to review the latest progress." },
  "project-task": { title: "Project task activity recorded", body: "A project task was created or updated. Open the project workspace to review the activity." },
  "project-created": { title: "New client project created", body: "A new project record was created. Open the project workspace to review its setup and ownership." },
  "proposal-issued": { title: "Client proposal issued", body: "A proposal was prepared and issued to a client. Open the commercial workflow to review its status." },
  "quote-issued": { title: "Client quotation issued", body: "A quotation was issued to a client. Open the commercial workflow to review its status." },
  "contract-issued": { title: "Client contract issued", body: "A contract was issued for client review. Open the commercial workflow to review its status." },
  "order-created": { title: "Client order created", body: "A commercial order was created. Open the commercial workflow to review the order status." },
  "invoice-issued": { title: "Client invoice issued", body: "An invoice was issued to a client. Open Finance to review its status; confidential payment details are not included in this notification." },
  "payment-confirmed": { title: "Client payment verified", body: "A client payment was verified and recorded. Open Finance to review the transaction and ledger status; amounts and account details are intentionally omitted." },
  "payment-received": { title: "Client payment received", body: "A client payment was received and recorded. Open Finance to review its status; confidential financial details are intentionally omitted." },
  "payment-failed": { title: "Client payment needs attention", body: "A client payment attempt was not completed. Open Finance to review the payment status and next steps." },
  "refund-processed": { title: "Client refund processed", body: "A refund was processed and recorded. Open Finance to review its status; confidential financial details are intentionally omitted." },
  "refund-failed": { title: "Client refund needs attention", body: "A refund operation did not complete successfully. Open Finance to review the status and diagnostic details." },
};
function describeNotification(input: Omit<CreatePlatformNotificationInput, "recipientId">) {
  // Canonical event copy also replaces overly specific titles/bodies that could
  // expose task names, request contents or confidential finance information.
  const category = resolveNotificationCategory(input);
  const normalizedInput = { ...input, category };
  const copy = NOTIFICATION_COPY[category];
  if (copy) return { ...normalizedInput, ...copy };
  const generic = /^(?:created|updated|deleted|modified|processed|completed)\s+.+$/i.test(normalizedInput.title.trim());
  if (!generic) return normalizedInput;
  const eventTarget = normalizedInput.title.trim().replace(/^(?:created|updated|deleted|modified|processed|completed)\s+/i, "");
  const target = String(normalizedInput.metadata?.targetType || normalizedInput.sourceType || eventTarget || "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_]+/g, " ").trim();
  const moduleName = String(normalizedInput.metadata?.module || "").replace(/[-_]+/g, " ").trim();
  const verb = /deleted/i.test(normalizedInput.title) ? "removed" : /created/i.test(normalizedInput.title) ? "created" : /processed|completed/i.test(normalizedInput.title) ? "completed" : "updated";
  if (/^push(?:\s|$)/i.test(target) || /^push$/i.test(eventTarget)) {
    return { ...normalizedInput, title: "Notification delivery settings updated", body: "The notification delivery configuration was changed. Open Notification Settings to review the current device and delivery status." };
  }
  if (target || moduleName) {
    const subject = target || moduleName;
    const displaySubject = subject.toLowerCase() === "client" ? "client account" : subject;
    return { ...normalizedInput, title: "TGO " + displaySubject + " " + (verb === "removed" ? "removed" : verb === "created" ? "created" : "updated"), body: "A " + displaySubject + " was " + verb + ". Open the linked workspace to review the activity and its next steps." };
  }
  return { ...normalizedInput, title: "TGO platform activity recorded", body: "A platform operation was recorded. Open the notification to review its details and audit history." };
}

async function notifyUsersDirect(ids: Array<string | Types.ObjectId>, input: Omit<CreatePlatformNotificationInput, "recipientId">) {
  await connectToDatabase();
  const copy = describeNotification(input);
  const unique = [...new Set(ids.map(String))].filter((id) => /^[a-f0-9]{24}$/i.test(id));
  return Promise.all(unique.map((recipientId) => {
    const safeHref = input.href && input.href.startsWith("/") && !input.href.startsWith("//") ? input.href : undefined;
    const safe = { ...copy, recipientId, href: safeHref, metadata: sanitizePlatformMetadata(input.metadata || {}) as Record<string, unknown> };
    return (async () => {
      let created = false;
      let notification;
      if (input.dedupeKey) {
        notification = await PlatformNotification.findOne({ recipientId, dedupeKey: input.dedupeKey });
        if (notification) return notification;
      }
      try {
        notification = await PlatformNotification.create(safe);
        created = true;
      } catch (error) {
        if (input.dedupeKey && (error as { code?: number })?.code === 11000) {
          return PlatformNotification.findOne({ recipientId, dedupeKey: input.dedupeKey });
        }
        throw error;
      }
      if (created) {
        await sendAdminPush({
          title: safe.title,
          body: safe.body,
          url: safeHref || "/",
          category: safe.category,
          tag: "platform-notification-" + String(notification?._id),
          conversationId: typeof input.metadata?.conversationId === "string" ? input.metadata.conversationId : undefined,
          aiScope: input.metadata?.aiScope === "public" || input.metadata?.aiScope === "client" || input.metadata?.aiScope === "admin" ? input.metadata.aiScope : undefined,
        }, recipientId).then((result) => {
          if (result.failed) console.error("[Push] Platform notification delivery had failures:", { recipientId, failed: result.failed });
        }).catch((error) => console.error("[Push] Platform notification delivery failed:", error));
      }
      return notification;
    })();
  }));
}

/** Direct recipients plus founder and every active staff role granted View permission for the event's module. */
export async function notifyUsers(ids: Array<string | Types.ObjectId>, input: Omit<CreatePlatformNotificationInput, "recipientId">) {
  return notifyUsersDirect(ids, input);
}

export async function createPlatformNotification(input: CreatePlatformNotificationInput) {
  const { recipientId, ...rest } = input;
  return notifyUsersDirect([recipientId], rest);
}

export async function notifyUser(id: string | Types.ObjectId, input: Omit<CreatePlatformNotificationInput, "recipientId">) {
  return notifyUsersDirect([id], input);
}

export async function notifyRole(roleSlug: string, input: Omit<CreatePlatformNotificationInput, "recipientId">) {
  await connectToDatabase();
  const role = await Role.findOne({ slug: roleSlug }).select("_id").lean();
  if (!role) return [];
  const users = await User.find({ role: role._id, accountType: "staff", isBanned: false }).select("_id").lean();
  return notifyUsersDirect(users.map((user) => user._id), input);
}

export async function notifyAccountType(accountType: "staff" | "client", input: Omit<CreatePlatformNotificationInput, "recipientId">) {
  await connectToDatabase();
  const users = await User.find({ accountType, isBanned: false }).select("_id").lean();
  return notifyUsersDirect(users.map((user) => user._id), input);
}

/** Explicit founder-facing producer; module viewers are included automatically. */
export async function notifyFounders(input: Omit<CreatePlatformNotificationInput, "recipientId">) {
  const recipients = await roleRecipients(input);
  return Promise.all(recipients.map((recipient) => notifyUsersDirect(
    [recipient.id],
    recipient.isFounder
      ? input
      : { ...input, href: "/workforce/notifications", actionLabel: "View notification details" }
  )));
}
