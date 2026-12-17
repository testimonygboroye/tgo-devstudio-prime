import { randomBytes, createHash, randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { unauthorizedResponse, forbiddenResponse } from "@/lib/auth/authorize";
import { verifyPassword } from "@/lib/auth/passwords";
import { sendNotificationEmail } from "@/lib/email/sendEmail";
import ScheduledOperation from "@/models/ScheduledOperation";

export const dynamic = "force-dynamic";
const permissionByKind: Record<string,string> = {
  analytics_rollover: "founder.analytics.rollover",
  site_lock: "founder.website.access.manage",
  site_unlock: "founder.website.access.manage",
  account_deletion: "founder.accounts.delete",
};
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

export async function GET(request: NextRequest) {
  const session = await getAuthenticatedSession(request);
  if (!session) return unauthorizedResponse();
  if (!session.role.isFounderRole && !session.role.featurePermissions?.includes("founder.operations.manage")) return forbiddenResponse("Founder operations access required.");
  await connectToDatabase();
  const operations = await ScheduledOperation.find().sort({ executeAt: 1 }).select("-confirmationTokenHash").limit(100).lean();
  return NextResponse.json({ status: "ok", operations }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const session = await getAuthenticatedSession(request);
  if (!session) return unauthorizedResponse();
  const body = await request.json().catch(() => null);
  const kind = body?.kind as string;
  const permission = permissionByKind[kind];
  if (!permission) return NextResponse.json({ error: "Unsupported operation." }, { status: 400 });
  if (!session.role.isFounderRole && !session.role.featurePermissions?.includes(permission)) return forbiddenResponse("You have not been granted permission for this operation.");
  if (typeof body?.email !== "string" || body.email.trim().toLowerCase() !== session.user.email.toLowerCase() || typeof body?.password !== "string") return NextResponse.json({ error: "Enter your own founder-authorized email and password." }, { status: 400 });
  if (!(await verifyPassword(body.password, session.user.passwordHash))) return NextResponse.json({ error: "Password verification failed." }, { status: 403 });
  const executeAt = new Date(body.executeAt);
  if (Number.isNaN(executeAt.getTime()) || executeAt.getTime() < Date.now() - 30000) return NextResponse.json({ error: "Choose a valid future date and time." }, { status: 400 });
  if (kind === "account_deletion" && (!Array.isArray(body.payload?.userIds) || !body.payload.userIds.length)) return NextResponse.json({ error: "Select at least one account." }, { status: 400 });
  await connectToDatabase();
  const operationKey = randomUUID();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 20 * 60 * 1000);
  const operation = await ScheduledOperation.create({ operationKey, kind, status: "pending_confirmation", executeAt, payload: body.payload || {}, createdBy: String(session.user._id), confirmationTokenHash: hash(token), confirmationExpiresAt: expiresAt });
  const origin = request.headers.get("origin") || new URL(request.url).origin;
  const confirmUrl = new URL("/founder-confirmation", origin);
  confirmUrl.searchParams.set("operation", operationKey);
  confirmUrl.searchParams.set("token", token);
  const mail = await sendNotificationEmail({
    toEmail: session.user.email, toName: session.user.name,
    subject: "Confirm a sensitive TGO DevStudio operation",
    htmlContent: `<p>A sensitive operation was requested for your TGO DevStudio account.</p><p>Operation: <strong>${kind.replace(/_/g," ")}</strong></p><p>Scheduled time: <strong>${executeAt.toISOString()}</strong></p><p>This link expires in 20 minutes and can only be used once.</p><p><a href="${confirmUrl.toString()}">Review and confirm operation</a></p><p>If you did not request this, ignore this email and cancel the pending operation from the Founder Operations page.</p>`,
  });
  if (!mail.success) {
    await ScheduledOperation.updateOne({ _id: operation._id }, { $set: { status: "failed", lastError: "Confirmation email could not be delivered." }, $unset: { confirmationTokenHash: 1 } });
    return NextResponse.json({ error: "Confirmation email could not be sent. The operation was not scheduled.", detail: mail.error }, { status: 503 });
  }
  return NextResponse.json({ status: "confirmation_sent", operationKey, confirmationExpiresAt: expiresAt.toISOString() }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const session = await getAuthenticatedSession(request);
  if (!session) return unauthorizedResponse();
  if (!session.role.isFounderRole && !session.role.featurePermissions?.includes("founder.operations.manage")) return forbiddenResponse("Founder operations access required.");
  const { operationKey } = await request.json().catch(() => ({}));
  if (typeof operationKey !== "string") return NextResponse.json({ error: "Operation key required." }, { status: 400 });
  await connectToDatabase();
  const result = await ScheduledOperation.updateOne({ operationKey, status: { $in: ["pending_confirmation","scheduled"] } }, { $set: { status: "cancelled", cancelledAt: new Date() }, $unset: { confirmationTokenHash: 1 } });
  if (!result.modifiedCount) return NextResponse.json({ error: "Operation cannot be cancelled because it is no longer pending." }, { status: 409 });
  return NextResponse.json({ status: "cancelled" });
}
