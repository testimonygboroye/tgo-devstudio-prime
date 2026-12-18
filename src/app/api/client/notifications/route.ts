import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { getServerSession } from "@/lib/auth/serverSession";
import { connectToDatabase } from "@/lib/db";
import PlatformNotification from "@/models/PlatformNotification";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getServerSession();
  if (!session || session.user.accountType !== "client" || !session.user.isEmailVerified) return NextResponse.json({ error: "Verified client sign-in required." }, { status: 401 });
  await connectToDatabase();
  const items = await PlatformNotification.find({ recipientId: session.user._id }).sort({ createdAt: -1 }).limit(50).lean();
  return NextResponse.json({ notifications: items.map((item) => ({
    id: String(item._id), category: item.category, title: item.title, body: item.body,
    href: item.href || "", readAt: item.readAt?.toISOString() || null, createdAt: item.createdAt.toISOString(),
  })) }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: NextRequest) {
  const session = await getServerSession();
  if (!session || session.user.accountType !== "client" || !session.user.isEmailVerified) return NextResponse.json({ error: "Verified client sign-in required." }, { status: 401 });
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  await connectToDatabase();
  if (body.markAllRead === true || body.markAllUnread === true) {
    const markRead = body.markAllRead === true;
    await PlatformNotification.updateMany(
      { recipientId: session.user._id, readAt: markRead ? { $exists: false } : { $exists: true } },
      markRead ? { $set: { readAt: new Date() } } : { $unset: { readAt: 1 } },
    );
  } else if (Array.isArray(body.ids) && body.ids.length && ["read", "unread"].includes(String(body.action))) {
    const ids = [...new Set(body.ids.filter((id): id is string => typeof id === "string" && Types.ObjectId.isValid(id)))].slice(0, 100);
    if (!ids.length) return NextResponse.json({ error: "Select valid notification ids." }, { status: 400 });
    const markRead = body.action === "read";
    await PlatformNotification.updateMany({ _id: { $in: ids }, recipientId: session.user._id }, markRead ? { $set: { readAt: new Date() } } : { $unset: { readAt: 1 } });
  } else if (typeof body.id === "string" && Types.ObjectId.isValid(body.id)) {
    const action = String(body.action || "read");
    if (action === "read") await PlatformNotification.updateOne({ _id: body.id, recipientId: session.user._id }, { $set: { readAt: new Date() } });
    else if (action === "unread") await PlatformNotification.updateOne({ _id: body.id, recipientId: session.user._id }, { $unset: { readAt: 1 } });
    else return NextResponse.json({ error: "Unsupported notification action." }, { status: 400 });
  } else return NextResponse.json({ error: "Provide a valid notification id, selected ids, or a mark-all action." }, { status: 400 });
  return NextResponse.json({ ok: true });
}
