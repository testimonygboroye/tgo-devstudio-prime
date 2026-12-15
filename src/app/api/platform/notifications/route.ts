import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { getServerSession } from "@/lib/auth/serverSession";
import { connectToDatabase } from "@/lib/db";
import { getAdminBasePath } from "@/lib/adminPath";
import PlatformNotification from "@/models/PlatformNotification";
import PlatformAuditEvent from "@/models/PlatformAuditEvent";
import Message from "@/models/Message";

export const dynamic = "force-dynamic";

const NOTIFICATION_CATEGORY_CATALOG = [
  "recruitment-application", "consultation-request", "project-change-request",
  "client-project-review", "testimonial-review", "support-assignment",
  "customer-enquiry", "project-assignment", "client-project-request",
  "customer-support", "customer-support-reply", "customer-support-status",
  "support-escalation", "ai-task-completed", "ai-task-failed", "ai-approval",
  "ai-provider-failure", "notification-test", "push", "project-deliverable",
  "project-milestone", "project-status", "project-task", "project-created",
  "proposal-issued", "quote-issued", "contract-issued", "order-created",
  "invoice-issued", "payment-confirmed", "payment-received", "payment-failed",
  "refund-processed", "refund-failed", "workforce", "workspace",
  "workspace-message", "workspace-invitation", "workspace-comment",
  "client-enquiry", "client-enquiry-assignment", "admin-message",
  "role-change-request",
] as const;

type NotificationAggregateCount = {
  totalCount?: number;
  unreadCount?: number;
  actionRequiredCount?: number;
  badgeCount?: number;
  pendingCount?: number;
  resolvedCount?: number;
};

type NotificationCategoryAggregate = NotificationAggregateCount & {
  category?: string;
  _id?: string;
};

type PlatformNotificationAggregateItem = {
  _id: Types.ObjectId;
  category: string;
  title: string;
  body: string;
  href?: string | null;
  actionLabel?: string;
  priority?: string;
  requiresAction?: boolean;
  status?: string;
  readAt?: Date | string | null;
  resolvedAt?: Date | string | null;
  createdAt: Date | string;
};

type LegacyMessageAggregateItem = {
  _id: Types.ObjectId;
  type?: string;
  title: string;
  body: string;
  status: "new" | "read" | "unread" | "archived";
  createdAt: Date | string;
  updatedAt?: Date | string;
};

type NotificationFacetData = {
  items: PlatformNotificationAggregateItem[];
  counts: NotificationAggregateCount[];
  categories: NotificationCategoryAggregate[];
};

type LegacyMessageFacetData = {
  items: LegacyMessageAggregateItem[];
  counts: NotificationAggregateCount[];
  categories: NotificationCategoryAggregate[];
};

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

async function sessionAuth() {
  const session = await getServerSession();
  if (!session) {
    return { session: null, response: NextResponse.json({ error: "Authentication required." }, { status: 401 }) };
  }
  return { session, response: null };
}

export async function GET(request: NextRequest) {
  const auth = await sessionAuth();
  if (auth.response || !auth.session) return auth.response || NextResponse.json({ error: "Authentication required." }, { status: 401 });

  await connectToDatabase();
  const params = request.nextUrl.searchParams;
  const requestedLimit = Number(params.get("limit") || 30);
  const limit = Number.isFinite(requestedLimit) ? Math.min(100, Math.max(1, Math.floor(requestedLimit))) : 30;
  const state = params.get("state") || "all";
  const category = (params.get("category") || "all").trim();
  const recipientId = auth.session.user._id;
  const recipientObjectId = new Types.ObjectId(String(recipientId));

  const filter: Record<string, unknown> = { status: { $ne: "dismissed" } };
  if (category && category !== "all") filter.category = category;
  if (state === "unread") filter.readAt = { $exists: false };
  else if (state === "read") filter.readAt = { $exists: true };
  else if (state === "action") {
    filter.requiresAction = true;
    filter.status = "open";
  } else if (state === "resolved") filter.status = "resolved";

  // Legacy Message records are still used for internal/admin messages. Include
  // them in the same centre so the global badge never omits this inbox.
  const legacyFilter: Record<string, unknown> = {};
  if (category === "admin-message") legacyFilter.type = "general";
  else if (category === "role-change-request") legacyFilter.type = "roleChangeRequest";
  else if (category !== "all") legacyFilter._id = { $exists: false };

  if (state === "unread") legacyFilter.status = { $in: ["new", "unread"] };
  else if (state === "read") legacyFilter.status = "read";
  else if (state === "action") legacyFilter.status = { $ne: "archived" };
  else if (state === "resolved") legacyFilter.status = "archived";

  // Two faceted aggregations keep the shared 15-second header refresh light on
  // MongoDB: each source returns its list, global counts and category counts
  // in one database round-trip.
  const [platformAggregate, legacyAggregate] = await Promise.all([
    PlatformNotification.aggregate([
      { $match: { recipientId: recipientObjectId } },
      {
        $facet: {
          items: [
            { $match: filter },
            { $sort: { createdAt: -1 } },
            { $limit: limit },
            {
              $project: {
                category: 1, title: 1, body: 1, href: 1, actionLabel: 1,
                priority: 1, requiresAction: 1, status: 1, readAt: 1,
                resolvedAt: 1, createdAt: 1,
              },
            },
          ],
          counts: [
            { $match: { status: { $ne: "dismissed" } } },
            {
              $group: {
                _id: null,
                totalCount: { $sum: 1 },
                unreadCount: {
                  $sum: { $cond: [{ $eq: [{ $ifNull: ["$readAt", null] }, null] }, 1, 0] },
                },
                actionRequiredCount: {
                  $sum: {
                    $cond: [
                      { $and: [{ $eq: ["$requiresAction", true] }, { $eq: ["$status", "open"] }] },
                      1,
                      0,
                    ],
                  },
                },
                badgeCount: {
                  $sum: {
                    $cond: [
                      {
                        $or: [
                          { $eq: [{ $ifNull: ["$readAt", null] }, null] },
                          { $and: [{ $eq: ["$requiresAction", true] }, { $eq: ["$status", "open"] }] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
                resolvedCount: { $sum: { $cond: [{ $eq: ["$status", "resolved"] }, 1, 0] } },
              },
            },
          ],
          categories: [
            { $match: { status: { $ne: "dismissed" } } },
            {
              $group: {
                _id: { $ifNull: ["$category", "other"] },
                totalCount: { $sum: 1 },
                unreadCount: {
                  $sum: { $cond: [{ $eq: [{ $ifNull: ["$readAt", null] }, null] }, 1, 0] },
                },
                actionRequiredCount: {
                  $sum: {
                    $cond: [
                      { $and: [{ $eq: ["$requiresAction", true] }, { $eq: ["$status", "open"] }] },
                      1,
                      0,
                    ],
                  },
                },
                pendingCount: {
                  $sum: {
                    $cond: [
                      {
                        $or: [
                          { $eq: [{ $ifNull: ["$readAt", null] }, null] },
                          { $and: [{ $eq: ["$requiresAction", true] }, { $eq: ["$status", "open"] }] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
              },
            },
            {
              $project: {
                _id: 0, category: "$_id", totalCount: 1, unreadCount: 1,
                actionRequiredCount: 1, pendingCount: 1,
              },
            },
            { $sort: { pendingCount: -1, totalCount: -1, category: 1 } },
          ],
        },
      },
    ]),
    Message.aggregate([
      { $match: { recipient: recipientObjectId } },
      {
        $facet: {
          items: [
            { $match: legacyFilter },
            { $sort: { createdAt: -1 } },
            { $limit: limit },
            { $project: { type: 1, title: 1, body: 1, status: 1, createdAt: 1, updatedAt: 1 } },
          ],
          counts: [
            {
              $group: {
                _id: null,
                totalCount: { $sum: 1 },
                unreadCount: {
                  $sum: { $cond: [{ $in: ["$status", ["new", "unread"]] }, 1, 0] },
                },
                actionRequiredCount: {
                  $sum: {
                    $cond: [
                      { $ne: ["$status", "archived"] },
                      1,
                      0,
                    ],
                  },
                },
                badgeCount: {
                  $sum: {
                    $cond: [
                      { $ne: ["$status", "archived"] },
                      1,
                      0,
                    ],
                  },
                },
                resolvedCount: { $sum: { $cond: [{ $eq: ["$status", "archived"] }, 1, 0] } },
              },
            },
          ],
          categories: [
            {
              $group: {
                _id: "$type",
                totalCount: { $sum: 1 },
                unreadCount: {
                  $sum: { $cond: [{ $in: ["$status", ["new", "unread"]] }, 1, 0] },
                },
                actionRequiredCount: {
                  $sum: {
                    $cond: [
                      { $ne: ["$status", "archived"] },
                      1,
                      0,
                    ],
                  },
                },
                pendingCount: {
                  $sum: {
                    $cond: [
                      {
                        $or: [
                          { $in: ["$status", ["new", "unread"]] },
                          { $ne: ["$status", "archived"] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
              },
            },
          ],
        },
      },
    ]),
  ]);

  const platformData = (platformAggregate[0] || { items: [], counts: [], categories: [] }) as NotificationFacetData;
  const legacyData = (legacyAggregate[0] || { items: [], counts: [], categories: [] }) as LegacyMessageFacetData;
  const platformCounts = platformData.counts[0] || {};
  const legacyCounts = legacyData.counts[0] || {};
  const items = platformData.items || [];
  const legacyMessages = legacyData.items || [];
  const categoryRows = platformData.categories || [];
  const legacyCategoryRows = legacyData.categories || [];

  const categorySummaryMap = new Map<
    string,
    { totalCount: number; unreadCount: number; actionRequiredCount: number; pendingCount: number }
  >();
  for (const row of categoryRows) {
    categorySummaryMap.set(String(row.category), {
      totalCount: Number(row.totalCount || 0),
      unreadCount: Number(row.unreadCount || 0),
      actionRequiredCount: Number(row.actionRequiredCount || 0),
      pendingCount: Number(row.pendingCount || 0),
    });
  }
  for (const row of legacyCategoryRows) {
    const legacyCategory = row._id === "roleChangeRequest" ? "role-change-request" : "admin-message";
    categorySummaryMap.set(legacyCategory, {
      totalCount: Number(row.totalCount || 0),
      unreadCount: Number(row.unreadCount || 0),
      actionRequiredCount: Number(row.actionRequiredCount || 0),
      pendingCount: Number(row.pendingCount || 0),
    });
  }

  const categorySummaries = [...new Set([
    ...NOTIFICATION_CATEGORY_CATALOG,
    ...categoryRows.map((row) => String(row.category)),
    ...legacyCategoryRows.map((row) => row._id === "roleChangeRequest" ? "role-change-request" : "admin-message"),
  ])]
    .map((categoryName) => ({
      category: categoryName,
      ...(categorySummaryMap.get(categoryName) || {
        totalCount: 0,
        unreadCount: 0,
        actionRequiredCount: 0,
        pendingCount: 0,
      }),
    }))
    .sort((a, b) => b.pendingCount - a.pendingCount || b.totalCount - a.totalCount || a.category.localeCompare(b.category));

  const platformItems = items.map((item) => ({
    id: String(item._id),
    category: item.category,
    title: item.title,
    body: item.body,
    href: item.href || null,
    actionLabel: item.actionLabel || "Open related activity",
    priority: item.priority || "normal",
    requiresAction: Boolean(item.requiresAction),
    status: item.status || "open",
    readAt: item.readAt ? toIso(item.readAt) : null,
    resolvedAt: item.resolvedAt ? toIso(item.resolvedAt) : null,
    createdAt: toIso(item.createdAt),
  }));
  const legacyItems = legacyMessages.map((item) => {
    const isRoleChangeRequest = item.type === "roleChangeRequest";
    const isResolved = item.status === "archived";
    const isUnread = item.status === "new" || item.status === "unread";
    const messageTimestamp = toIso(item.updatedAt || item.createdAt);
    return {
      id: "message:" + String(item._id),
      category: isRoleChangeRequest ? "role-change-request" : "admin-message",
      title: item.title,
      body: item.body,
      href: getAdminBasePath() + "/messages",
      actionLabel: "Open message",
      priority: isRoleChangeRequest ? "high" : "normal",
      requiresAction: true,
      status: isResolved ? "resolved" : "open",
      readAt: isUnread ? null : messageTimestamp,
      resolvedAt: isResolved ? messageTimestamp : null,
      createdAt: new Date(item.createdAt).toISOString(),
    };
  });
  const notificationItems = [...platformItems, ...legacyItems]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, limit);

  const response = NextResponse.json({
    notifications: notificationItems,
    unreadCount: Number(platformCounts.unreadCount || 0) + Number(legacyCounts.unreadCount || 0),
    actionRequiredCount: Number(platformCounts.actionRequiredCount || 0) + Number(legacyCounts.actionRequiredCount || 0),
    badgeCount: Number(platformCounts.badgeCount || 0) + Number(legacyCounts.badgeCount || 0),
    totalCount: Number(platformCounts.totalCount || 0) + Number(legacyCounts.totalCount || 0),
    resolvedCount: Number(platformCounts.resolvedCount || 0) + Number(legacyCounts.resolvedCount || 0),
    categorySummaries,
  });

  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}

export async function PATCH(request: NextRequest) {
  const auth = await sessionAuth();
  if (auth.response || !auth.session) return auth.response || NextResponse.json({ error: "Authentication required." }, { status: 401 });

  let body: { id?: unknown; action?: unknown; markAllRead?: unknown; scope?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  await connectToDatabase();
  const recipientId = auth.session.user._id;
  let modifiedCount = 0;
  let auditAction = "";

  if (body.action === "read-ai-chat" && ["client", "admin"].includes(String(body.scope))) {
    const result = await PlatformNotification.updateMany(
      {
        recipientId,
        "metadata.aiScope": String(body.scope),
        readAt: { $exists: false },
        status: { $ne: "dismissed" },
      },
      { $set: { readAt: new Date() } },
    );
    modifiedCount = result.modifiedCount;
    auditAction = "notification.ai_chat_read";
  } else if (body.markAllRead === true) {
    const [platformResult, legacyResult] = await Promise.all([
      PlatformNotification.updateMany(
        { recipientId, readAt: { $exists: false }, status: { $ne: "dismissed" } },
        { $set: { readAt: new Date() } },
      ),
      Message.updateMany(
        { recipient: recipientId, status: { $in: ["new", "unread"] } },
        { $set: { status: "read" } },
      ),
    ]);
    modifiedCount = platformResult.modifiedCount + legacyResult.modifiedCount;
    auditAction = "notifications.mark_all_read";
  } else if (typeof body.id === "string" && body.id.startsWith("message:")) {
    const messageId = body.id.slice("message:".length);
    if (!Types.ObjectId.isValid(messageId)) {
      return NextResponse.json({ error: "Invalid message notification id." }, { status: 400 });
    }
    const message = await Message.findOne({ _id: messageId, recipient: recipientId }).select("_id status");
    if (!message) return NextResponse.json({ error: "Message notification not found." }, { status: 404 });

    const operation = String(body.action || "read");
    let nextStatus: "new" | "read" | "unread" | "archived";
    if (operation === "read") nextStatus = message.status === "archived" ? "archived" : "read";
    else if (operation === "unread" || operation === "reopen") nextStatus = "unread";
    else if (operation === "resolve" || operation === "dismiss") nextStatus = "archived";
    else return NextResponse.json({ error: "Unsupported notification action." }, { status: 400 });

    const result = await Message.updateOne(
      { _id: messageId, recipient: recipientId },
      { $set: { status: nextStatus } },
    );
    modifiedCount = result.modifiedCount;
    auditAction = "notification.message_" + operation;
  } else if (typeof body.id === "string" && Types.ObjectId.isValid(body.id)) {
    const item = await PlatformNotification.findOne({ _id: body.id, recipientId });
    if (!item) return NextResponse.json({ error: "Notification not found." }, { status: 404 });

    const operation = String(body.action || "read");
    if (operation === "read") {
      if (!item.readAt) item.readAt = new Date();
    } else if (operation === "unread") {
      item.readAt = undefined;
    } else if (operation === "resolve") {
      item.status = "resolved";
      item.resolvedAt = new Date();
      item.resolvedBy = String(recipientId);
      if (!item.readAt) item.readAt = new Date();
    } else if (operation === "reopen") {
      item.status = "open";
      item.resolvedAt = undefined;
      item.resolvedBy = undefined;
    } else if (operation === "dismiss") {
      item.status = "dismissed";
      if (!item.readAt) item.readAt = new Date();
    } else {
      return NextResponse.json({ error: "Unsupported notification action." }, { status: 400 });
    }

    await item.save();
    modifiedCount = 1;
    auditAction = "notification." + operation;
  } else {
    return NextResponse.json({ error: "Provide a notification id or markAllRead: true." }, { status: 400 });
  }

  if (modifiedCount) {
    await PlatformAuditEvent.create({
      actorType: "human",
      actorId: String(recipientId),
      actorLabel: auth.session.user.name,
      action: auditAction,
      module: "notifications",
      outcome: "success",
      metadata: { count: modifiedCount },
    });
  }

  return NextResponse.json({ success: true, modifiedCount });
}
