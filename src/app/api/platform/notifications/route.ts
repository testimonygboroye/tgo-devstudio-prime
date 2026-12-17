import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { getServerSession } from "@/lib/auth/serverSession";
import { connectToDatabase } from "@/lib/db";
import PlatformNotification from "@/models/PlatformNotification";
import { UnifiedConversation, UnifiedMessage } from "@/models/UnifiedConversation";
import PlatformAuditEvent from "@/models/PlatformAuditEvent";

export const dynamic = "force-dynamic";

async function sessionAuth() {
  const session = await getServerSession();
  if (!session) {
    return {
      session: null,
      response: NextResponse.json({ error: "Authentication required." }, { status: 401 }),
    };
  }
  return { session, response: null };
}

export async function GET(request: NextRequest) {
  const auth = await sessionAuth();
  if (auth.response || !auth.session) return auth.response;

  await connectToDatabase();
  const params = request.nextUrl.searchParams;
  const requestedLimit = Number(params.get("limit") || 30);
  const limit = Number.isFinite(requestedLimit)
    ? Math.min(100, Math.max(1, Math.floor(requestedLimit)))
    : 30;
  const state = params.get("state") || "all";
  const category = params.get("category")?.trim().slice(0, 80);
  const rawCursor = params.get("cursor");
  let cursorFilter: Record<string, unknown> | null = null;
  if (rawCursor) {
    const separator = rawCursor.lastIndexOf("|");
    const cursorDate = separator > 0 ? new Date(rawCursor.slice(0, separator)) : new Date(NaN);
    const cursorId = separator > 0 ? rawCursor.slice(separator + 1) : "";
    if (!Number.isFinite(cursorDate.getTime()) || !Types.ObjectId.isValid(cursorId)) {
      return NextResponse.json({ error: "Invalid notification page cursor." }, { status: 400 });
    }
    cursorFilter = {
      $or: [
        { createdAt: { $lt: cursorDate } },
        { createdAt: cursorDate, _id: { $lt: new Types.ObjectId(cursorId) } },
      ],
    };
  }

  const baseFilter: Record<string, unknown> = {
    recipientId: auth.session.user._id,
    status: { $ne: "dismissed" },
  };
  if (params.get("summary") === "1") {
    const [summary] = await PlatformNotification.aggregate([
      { $match: baseFilter },
      {
        $group: {
          _id: null,
          totalCount: { $sum: 1 },
          unreadCount: {
            $sum: { $cond: [{ $eq: [{ $type: "$readAt" }, "missing"] }, 1, 0] },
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
                    { $eq: [{ $type: "$readAt" }, "missing"] },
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
    ]);
    const response = NextResponse.json({
      totalCount: Number(summary?.totalCount || 0),
      unreadCount: Number(summary?.unreadCount || 0),
      actionRequiredCount: Number(summary?.actionRequiredCount || 0),
      badgeCount: Number(summary?.badgeCount || 0),
    });
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
    return response;
  }

  const filter: Record<string, unknown> = { ...baseFilter };

  if (state === "unread") filter.readAt = { $exists: false };
  if (state === "read") filter.readAt = { $exists: true };
  if (state === "action") {
    filter.requiresAction = true;
    filter.status = "open";
  }
  if (state === "resolved") filter.status = "resolved";
  if (category) filter.category = category;
  const filteredFilter = { ...filter };
  if (cursorFilter) Object.assign(filter, cursorFilter);

  const [items, unreadCount, readCount, actionRequiredCount, resolvedCount, badgeCount, totalCount, filteredCount, categoryCounts] =
    await Promise.all([
      PlatformNotification.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .limit(limit + 1)
        .select("category title body href actionLabel priority requiresAction status readAt resolvedAt createdAt")
        .lean(),
      PlatformNotification.countDocuments({
        ...baseFilter,
        readAt: { $exists: false },
      }),
      PlatformNotification.countDocuments({
        ...baseFilter,
        readAt: { $exists: true },
      }),
      PlatformNotification.countDocuments({
        ...baseFilter,
        requiresAction: true,
        status: "open",
      }),
      PlatformNotification.countDocuments({
        ...baseFilter,
        status: "resolved",
      }),
      // Opening a notification never clears an outstanding action from the badge.
      PlatformNotification.countDocuments({
        ...baseFilter,
        $or: [
          { readAt: { $exists: false } },
          { requiresAction: true, status: "open" },
        ],
      }),
      PlatformNotification.countDocuments(baseFilter),
      PlatformNotification.countDocuments(filteredFilter),
      PlatformNotification.aggregate([
        { $match: baseFilter },
        {
          $group: {
            _id: "$category",
            total: { $sum: 1 },
            unread: {
              $sum: { $cond: [{ $eq: [{ $type: "$readAt" }, "missing"] }, 1, 0] },
            },
            read: {
              $sum: { $cond: [{ $ne: [{ $type: "$readAt" }, "missing"] }, 1, 0] },
            },
            actionRequired: {
              $sum: {
                $cond: [
                  { $and: [{ $eq: ["$requiresAction", true] }, { $eq: ["$status", "open"] }] },
                  1,
                  0,
                ],
              },
            },
            resolved: {
              $sum: { $cond: [{ $eq: ["$status", "resolved"] }, 1, 0] },
            },
            badgeCount: {
              $sum: {
                $cond: [
                  {
                    $or: [
                      { $eq: [{ $type: "$readAt" }, "missing"] },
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
        { $sort: { total: -1, _id: 1 } },
      ]),
    ]);

  const hasMore = items.length > limit;
  const pageItems = hasMore ? items.slice(0, limit) : items;
  const lastItem = pageItems[pageItems.length - 1];
  const nextCursor = hasMore && lastItem
    ? `${lastItem.createdAt.toISOString()}|${String(lastItem._id)}`
    : null;

  const response = NextResponse.json({
    notifications: pageItems.map((item) => ({
      id: String(item._id),
      category: item.category,
      title: item.title,
      body: item.body,
      href: item.href || null,
      actionLabel: item.actionLabel || "View details",
      priority: item.priority || "normal",
      requiresAction: Boolean(item.requiresAction),
      status: item.status || "open",
      readAt: item.readAt?.toISOString() || null,
      resolvedAt: item.resolvedAt?.toISOString() || null,
      createdAt: item.createdAt.toISOString(),
    })),
    unreadCount,
    readCount,
    actionRequiredCount,
    resolvedCount,
    badgeCount,
    totalCount,
    filteredCount,
    hasMore,
    nextCursor,
    categoryCounts: categoryCounts.map((item) => ({
      category: String(item._id || "other"),
      total: Number(item.total || 0),
      unread: Number(item.unread || 0),
      read: Number(item.read || 0),
      actionRequired: Number(item.actionRequired || 0),
      resolved: Number(item.resolved || 0),
      badgeCount: Number(item.badgeCount || 0),
    })),
  });
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}

export async function PATCH(request: NextRequest) {
  const auth = await sessionAuth();
  if (auth.response || !auth.session) return auth.response;

  let body: { id?: unknown; ids?: unknown; action?: unknown; markAllRead?: unknown; scope?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  await connectToDatabase();
  const recipientId = auth.session.user._id;
  let modifiedCount = 0;
  let action = "";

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
    action = "notification.ai_chat_read";
  } else if ((body.action === "selected-read" || body.action === "selected-unread") && Array.isArray(body.ids)) {
    const ids = [...new Set(body.ids.filter((id): id is string => typeof id === "string" && Types.ObjectId.isValid(id)))].slice(0, 100);
    if (!ids.length) return NextResponse.json({ error: "Select at least one notification." }, { status: 400 });
    const selected = await PlatformNotification.find({ _id: { $in: ids }, recipientId, status: { $ne: "dismissed" } }).select("_id sourceType sourceId readAt").lean();
    if (body.action === "selected-read") {
      const result = await PlatformNotification.updateMany({ _id: { $in: ids }, recipientId, readAt: { $exists: false }, status: { $ne: "dismissed" } }, { $set: { readAt: new Date() } });
      const conversationIds = selected.filter(item => item.sourceType === "UnifiedConversation").map(item => String(item.sourceId)).filter(id => Types.ObjectId.isValid(id));
      if (conversationIds.length) await UnifiedMessage.updateMany({ conversationId: { $in: conversationIds.map(id => new Types.ObjectId(id)) }, senderId: { $ne: recipientId }, readBy: { $ne: recipientId }, deletedAt: { $exists: false } }, { $addToSet: { readBy: recipientId }, $set: { status: "read" } });
      modifiedCount = result.modifiedCount;
      action = "notifications.mark_selected_read";
    } else {
      const result = await PlatformNotification.updateMany({ _id: { $in: ids }, recipientId, status: { $ne: "dismissed" } }, { $unset: { readAt: 1 } });
      for (const item of selected.filter(item => item.sourceType === "UnifiedConversation" && item.sourceId && Types.ObjectId.isValid(String(item.sourceId)))) {
        const latest = await UnifiedMessage.findOne({ conversationId: new Types.ObjectId(String(item.sourceId)), senderId: { $ne: recipientId }, deletedAt: { $exists: false } }).sort({ createdAt: -1, _id: -1 }).select("_id").lean();
        if (latest) await UnifiedMessage.updateOne({ _id: latest._id }, { $pull: { readBy: recipientId }, $set: { status: "sent" } });
      }
      modifiedCount = result.modifiedCount;
      action = "notifications.mark_selected_unread";
    }
  } else if (body.markAllRead === true) {
    const conversationIds = await PlatformNotification.find({ recipientId, readAt: { $exists: false }, status: { $ne: "dismissed" }, sourceType: "UnifiedConversation" }).distinct("sourceId");
    const result = await PlatformNotification.updateMany(
      { recipientId, readAt: { $exists: false }, status: { $ne: "dismissed" } },
      { $set: { readAt: new Date() } },
    );
    if (conversationIds.length) await UnifiedMessage.updateMany({ conversationId: { $in: conversationIds.filter((id): id is string => typeof id === "string" && Types.ObjectId.isValid(id)).map(id => new Types.ObjectId(id)) }, senderId: { $ne: recipientId }, readBy: { $ne: recipientId }, deletedAt: { $exists: false } }, { $addToSet: { readBy: recipientId }, $set: { status: "read" } });
    modifiedCount = result.modifiedCount;
    action = "notifications.mark_all_read";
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
    if (item.sourceType === "UnifiedConversation" && item.sourceId && Types.ObjectId.isValid(String(item.sourceId))) {
      const conversationId = String(item.sourceId);
      const conversation = await UnifiedConversation.findOne({ _id: conversationId, memberIds: recipientId }).select("_id").lean();
      if (conversation) {
        if (operation === "read" || operation === "resolve") {
          await UnifiedMessage.updateMany({ conversationId, senderId: { $ne: recipientId }, readBy: { $ne: recipientId }, deletedAt: { $exists: false } }, { $addToSet: { readBy: recipientId }, $set: { status: "read" } });
        } else if (operation === "unread") {
          const latestIncoming = await UnifiedMessage.findOne({ conversationId, senderId: { $ne: recipientId }, deletedAt: { $exists: false } }).sort({ createdAt: -1, _id: -1 }).select("_id").lean();
          if (latestIncoming) await UnifiedMessage.updateOne({ _id: latestIncoming._id }, { $pull: { readBy: recipientId }, $set: { status: "sent" } });
        }
      }
    }
    modifiedCount = 1;
    action = "notification." + operation;
  } else {
    return NextResponse.json(
      { error: "Provide a notification id or markAllRead: true." },
      { status: 400 },
    );
  }

  if (modifiedCount) {
    await PlatformAuditEvent.create({
      actorType: "human",
      actorId: String(recipientId),
      actorLabel: auth.session.user.name,
      action,
      module: "notifications",
      outcome: "success",
      metadata: { count: modifiedCount },
    });
  }

  return NextResponse.json({ success: true, modifiedCount });
}
