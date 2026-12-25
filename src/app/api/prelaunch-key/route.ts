import { NextResponse } from "next/server";
import { createHash, randomBytes } from "node:crypto";
import { getServerSession } from "@/lib/auth/serverSession";
import { connectToDatabase } from "@/lib/db";
import PrelaunchControl from "@/models/PrelaunchControl";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({})) as { action?: string };
  const session = await getServerSession();
  const canPrepareLock = body.action === "prepare-lock" && Boolean(
    session?.role?.isFounderRole ||
    session?.role?.featurePermissions?.includes("founder.website.access.manage") ||
    session?.role?.featurePermissions?.includes("founder.website.access.schedule")
  );
  if (!session?.role?.isFounderRole && !canPrepareLock) {
    return NextResponse.json({ error: "Founder or authorized website-access permission required." }, { status: 403 });
  }
  const newKey = "TGO-" + randomBytes(32).toString("base64url");
  const accessKeyHash = createHash("sha256").update(newKey).digest("hex");
  if (body.action === "prepare-lock") {
    return NextResponse.json({ success: true, accessKey: newKey, accessKeyHash, message: "Lock key prepared. It becomes active only after the lock is confirmed and executed." }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  }
  await connectToDatabase();

  await PrelaunchControl.findOneAndUpdate(
    {},
    { $set: { accessKeyHash }, $setOnInsert: { deviceAccessVersion: 1, enabled: true } },
    { upsert: true, new: true, runValidators: true },
  );

  // Return the plaintext key only once. It is never stored or retrievable from the database.
  return NextResponse.json(
    { success: true, accessKey: newKey, message: "New team key created. Previous shared keys are now invalid. Existing authorised devices remain authorised." },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
