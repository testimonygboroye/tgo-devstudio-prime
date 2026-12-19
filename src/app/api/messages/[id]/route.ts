import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import Message from "@/models/Message";
import PlatformNotification from "@/models/PlatformNotification";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { unauthorizedResponse, forbiddenResponse } from "@/lib/auth/authorize";

interface RouteParams {
  params: Promise<{ id: string }>;
}

const VALID_STATUSES = ["new", "read", "unread", "archived"];

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  const session = await getAuthenticatedSession(request);
  if (!session) return unauthorizedResponse();

  const { id } = await params;
  if (!/^[a-f0-9]{24}$/i.test(id)) {
    return NextResponse.json({ status: "error", message: "Invalid message identifier." }, { status: 400 });
  }
  const body = await request.json().catch(() => null);
  const status = body && typeof body === "object" ? (body as { status?: unknown }).status : undefined;

  if (typeof status !== "string" || !VALID_STATUSES.includes(status)) {
    return NextResponse.json({ status: "error", message: "Invalid status." }, { status: 400 });
  }

  await connectToDatabase();
  const message = await Message.findById(id);

  if (!message) {
    return NextResponse.json({ status: "error", message: "Message not found." }, { status: 404 });
  }
  if (message.recipient.toString() !== session.user._id.toString()) {
    return forbiddenResponse("This message does not belong to you.");
  }

  message.status = status as typeof message.status;
  await message.save();
  if (status === "read" || status === "unread" || status === "new") {
    await PlatformNotification.updateMany(
      { recipientId: session.user._id, sourceType: "Message", sourceId: id },
      status === "read" ? { $set: { readAt: new Date() } } : { $unset: { readAt: 1 } },
    );
  }
  return NextResponse.json({ status: "ok", message: "Status updated." });
}
