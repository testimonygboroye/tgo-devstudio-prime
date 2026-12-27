import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { getServerSession } from "@/lib/auth/serverSession";
import HostRoutingConfig, { type HostRoutingDirection } from "@/models/HostRoutingConfig";

export const dynamic = "force-dynamic";
const DIRECTIONS: HostRoutingDirection[] = ["disabled", "vercel_to_render", "render_to_vercel"];

export async function GET() {
  await connectToDatabase();
  const config = await HostRoutingConfig.findOne({ key: "global" }).lean();
  const storedDirection = String(config?.direction || "disabled") as HostRoutingDirection;
  const direction = DIRECTIONS.includes(storedDirection) ? storedDirection : "disabled";
  return NextResponse.json(
    { direction, updatedAt: config?.updatedAt || null },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}

export async function PATCH(request: NextRequest) {
  const session = await getServerSession();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const canManage = session.role.isFounderRole || session.role.featurePermissions?.includes("founder.website.access.manage");
  if (!canManage) return NextResponse.json({ error: "Website access management permission required." }, { status: 403 });
  const body = await request.json().catch(() => null);
  const direction = body?.direction as HostRoutingDirection;
  if (!DIRECTIONS.includes(direction)) return NextResponse.json({ error: "Choose one source-to-destination routing direction or disable routing." }, { status: 400 });
  await connectToDatabase();
  const config = await HostRoutingConfig.findOneAndUpdate(
    { key: "global" },
    { $set: { direction, updatedBy: String(session.user._id) }, $setOnInsert: { key: "global" } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  ).lean();
  return NextResponse.json({ success: true, direction: config?.direction || "disabled", updatedAt: config?.updatedAt || new Date() });
}
