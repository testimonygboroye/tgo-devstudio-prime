import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { verifyPassword } from "@/lib/auth/passwords";
import ScheduledOperation from "@/models/ScheduledOperation";
export const dynamic = "force-dynamic";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
export async function POST(request: NextRequest) {
  const session = await getAuthenticatedSession(request);
  if (!session) return NextResponse.json({ error: "Sign in to confirm this operation." }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (typeof body?.operationKey !== "string" || typeof body?.token !== "string" || typeof body?.password !== "string") return NextResponse.json({ error: "Confirmation details are incomplete." }, { status: 400 });
  if (!(await verifyPassword(body.password, session.user.passwordHash))) return NextResponse.json({ error: "Password verification failed." }, { status: 403 });
  await connectToDatabase();
  const now = new Date();
  const operation = await ScheduledOperation.findOneAndUpdate(
    { operationKey: body.operationKey, createdBy: String(session.user._id), status: "pending_confirmation", confirmationTokenHash: hash(body.token), confirmationExpiresAt: { $gt: now }, confirmationUsedAt: { $exists: false } },
    { $set: { status: "scheduled", confirmedAt: now, confirmationUsedAt: now }, $unset: { confirmationTokenHash: 1 } },
    { new: true },
  );
  if (!operation) return NextResponse.json({ error: "This confirmation link is invalid, expired, already used, or no longer pending." }, { status: 410 });
  return NextResponse.json({ status: "scheduled", operationKey: operation.operationKey, executeAt: operation.executeAt.toISOString() });
}
