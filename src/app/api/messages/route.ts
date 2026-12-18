import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import Message from "@/models/Message";
import PlatformNotification from "@/models/PlatformNotification";
import { getAdminBasePath } from "@/lib/adminPath";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { unauthorizedResponse } from "@/lib/auth/authorize";

export async function GET(request: NextRequest) {
  const session = await getAuthenticatedSession(request);
  if (!session) return unauthorizedResponse();

  await connectToDatabase();

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");

  const filter: Record<string, unknown> = { recipient: session.user._id };
  if (status) filter.status = status;

  const messages = await Message.find(filter).sort({ createdAt: -1 }).lean();
  const legacyMessages = messages.filter((message) => message.status !== "archived");
  if (legacyMessages.length) {
    const sourceIds = legacyMessages.map((message) => String(message._id));
    const existing = await PlatformNotification.find({ recipientId: session.user._id, sourceType: "Message", sourceId: { $in: sourceIds } }).select("sourceId").lean();
    const existingIds = new Set(existing.map((notification) => String(notification.sourceId)));
    const missing = legacyMessages.filter((message) => !existingIds.has(String(message._id)));
    await Promise.all(missing.map((message) => PlatformNotification.create({
      recipientId: message.recipient,
      category: "messages",
      title: message.title || "New message",
      body: message.body || "You have a new message.",
      href: getAdminBasePath() + "/messages",
      actionLabel: message.type === "roleChangeRequest" ? "Review request" : "Open message",
      priority: "normal",
      requiresAction: message.type === "roleChangeRequest",
      status: "open",
      readAt: message.status === "read" ? message.updatedAt : undefined,
      dedupeKey: "message:" + String(message._id),
      sourceType: "Message",
      sourceId: String(message._id),
      metadata: { messageType: message.type, relatedId: message.relatedId ? String(message.relatedId) : undefined },
    })));
  }

  return NextResponse.json({ status: "ok", messages });
}

export async function PATCH(request: NextRequest) {
  const session = await getAuthenticatedSession(request);
  if (!session) return unauthorizedResponse();
  const body = await request.json().catch(() => null);
  if (!body || !["read", "unread"].includes(String(body.action))) {
    return NextResponse.json({ status: "error", message: "Choose read or unread." }, { status: 400 });
  }
  await connectToDatabase();
  const markRead = body.action === "read";
  const filter: Record<string, unknown> = {
    recipient: session.user._id,
    status: markRead ? { $in: ["new", "unread"] } : "read",
  };
  if (Array.isArray(body.ids)) {
    const ids = [...new Set(body.ids.filter((id: unknown): id is string => typeof id === "string" && /^[a-f\\d]{24}$/i.test(id)))].slice(0, 100);
    if (!ids.length) return NextResponse.json({ status: "error", message: "Select valid messages." }, { status: 400 });
    filter._id = { $in: ids };
  } else if (body.markAll !== true) {
    return NextResponse.json({ status: "error", message: "Select messages or use markAll." }, { status: 400 });
  }
  const matched = await Message.find(filter).select("_id").lean();
  const ids = matched.map((item) => String(item._id));
  const result = await Message.updateMany(filter, { $set: { status: markRead ? "read" : "unread" } });
  if (ids.length) {
    await PlatformNotification.updateMany(
      { recipientId: session.user._id, sourceType: "Message", sourceId: { $in: ids } },
      markRead ? { $set: { readAt: new Date() } } : { $unset: { readAt: 1 } },
    );
  }
  return NextResponse.json({ status: "ok", modifiedCount: result.modifiedCount });
}
