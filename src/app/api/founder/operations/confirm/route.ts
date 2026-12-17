import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { verifyPassword } from "@/lib/auth/passwords";
import ScheduledOperation from "@/models/ScheduledOperation";
import User from "@/models/User";
export const dynamic = "force-dynamic";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  if (typeof body?.operationKey !== "string" || typeof body?.token !== "string" || typeof body?.password !== "string") return NextResponse.json({ error: "Confirmation details are incomplete." }, { status: 400 });
  await connectToDatabase();
  const now = new Date();
  const operation = await ScheduledOperation.findOne({ operationKey: body.operationKey, status: "pending_confirmation", confirmationTokenHash: hash(body.token), confirmationExpiresAt: { $gt: now }, confirmationUsedAt: { $exists: false } }).select("+confirmationTokenHash");
  if (!operation) return NextResponse.json({ error: "This confirmation link is invalid, expired, already used, or no longer pending." }, { status: 410 });
  const user = await User.findById(operation.createdBy);
  if (!user || !(await verifyPassword(body.password, user.passwordHash))) return NextResponse.json({ error: "Founder account password verification failed." }, { status: 403 });
  operation.status = "scheduled"; operation.confirmedAt = now; operation.confirmationUsedAt = now; operation.confirmationTokenHash = undefined;
  await operation.save();
  return NextResponse.json({ status: "scheduled", operationKey: operation.operationKey, executeAt: operation.executeAt.toISOString() });
}
