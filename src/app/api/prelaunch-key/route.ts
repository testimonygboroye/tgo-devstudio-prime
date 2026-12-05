import { NextResponse } from "next/server";
import { createHash, randomBytes } from "node:crypto";
import { getServerSession } from "@/lib/auth/serverSession";
import { connectToDatabase } from "@/lib/db";
import PrelaunchControl from "@/models/PrelaunchControl";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const session = await getServerSession();
  if (!session?.role?.isFounderRole) {
    return NextResponse.json({ error: "Founder access required." }, { status: 403 });
  }

  await connectToDatabase();
  const newKey = "TGO-" + randomBytes(32).toString("base64url");
  const accessKeyHash = createHash("sha256").update(newKey).digest("hex");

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
