import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { getServerSession } from "@/lib/auth/serverSession";
import { connectToDatabase } from "@/lib/db";
import PlatformNotification from "@/models/PlatformNotification";
import PlatformAuditEvent from "@/models/PlatformAuditEvent";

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
  "client-enquiry", "client-enquiry-assignment",
] as const;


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

  const filter: Record<string, unknown> = {
    recipientId,
    status: { $ne: "dismissed" },
  };

  if (category && category !== "all") filter.category = category;
  if (state === "unread") filter.readAt = { $exists: false };
  else if (state === "read") filter.readAt = { $exists: true };
  else if (state === "action") {
    filter.requiresAction = true;
    filter.status = "open";
  } else if (state === "resolved") filter.status = "resolved";

  const recipientObjectId = new Types.ObjectId(String(recipientId));
  const [
    items,
    unreadCount,
    actionRequiredCount,
    badgeCount,
    totalCount,
    resolvedCount,
    categoryRows,
  ] = await Promise.all([
    PlatformNotification.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit)
      .select("category title body href actionLabel priority requiresAction status readAt resolvedAt createdAt")
      .lean(),
    PlatformNotification.countDocuments({
      recipientId,
      readAt: { $exists: false },
      status: { $ne: "dismissed" },
    }),
    PlatformNotification.countDocuments({
      recipientId,
      requiresAction: true,
      status: "open",
    }),
    PlatformNotification.countDocuments({
      recipientId,
      status: { $ne: "dismissed" },
      $or: [
        { readAt: { $exists: false } },
        { requiresAction: true, status: "open" },
      ],
    }),
    PlatformNotification.countDocuments({ recipientId, status: { $ne: "dismissed" } }),
    PlatformNotification.countDocuments({ recipientId, status: "resolved" }),
    PlatformNotification.aggregate([
      { $match: { recipientId: recipientObjectId, status: { $ne: "dismissed" } } },
      {
        $group: {
          _id: { $ifNull: ["$category", "other"] },
          totalCount: { $sum: 1 },
          unreadCount: {
            $sum: {
              $cond: [{ $eq: [{ $ifNull: ["$readAt", null] }, null] }, 1, 0],
            },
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
          _id: 0,
          category: "$_id",
          totalCount: 1,
          unreadCount: 1,
          actionRequiredCount: 1,
          pendingCount: 1,
        },
      },
      { $sort: { pendingCount: -1, totalCount: -1, category: 1 } },
    ]),
  ]);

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
  const categorySummaries = [...new Set([
    ...NOTIFICATION_CATEGORY_CATALOG,
    ...categoryRows.map((row) => String(row.category)),
  ])]
    .map((category) => ({
      category,
      ...(categorySummaryMap.get(category) || {
        totalCount: 0,
        unreadCount: 0,
        actionRequiredCount: 0,
        pendingCount: 0,
      }),
    }))
    .sort((a, b) => b.pendingCount - a.pendingCount || b.totalCount - a.totalCount || a.category.localeCompare(b.category));

  const response = NextResponse.json({
    notifications: items.map((item) => ({
      id: String(item._id),
      category: item.category,
      title: item.title,
      body: item.body,
      href: item.href || null,
      actionLabel: item.actionLabel || "Open related activity",
      priority: item.priority || "normal",
      requiresAction: Boolean(item.requiresAction),
      status: item.status || "open",
      readAt: item.readAt?.toISOString() || null,
      resolvedAt: item.resolvedAt?.toISOString() || null,
      createdAt: item.createdAt.toISOString(),
    })),
    unreadCount,
    actionRequiredCount,
    badgeCount,
    totalCount,
    resolvedCount,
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
    const result = await PlatformNotification.updateMany(
      { recipientId, readAt: { $exists: false }, status: { $ne: "dismissed" } },
      { $set: { readAt: new Date() } },
    );
    modifiedCount = result.modifiedCount;
    auditAction = "notifications.mark_all_read";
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
