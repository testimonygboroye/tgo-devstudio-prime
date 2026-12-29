import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/serverSession";
import { connectToDatabase } from "@/lib/db";
import User from "@/models/User";
import EmployeeProfile from "@/models/EmployeeProfile";

export const dynamic = "force-dynamic";
const DEFAULTS = { topDurationMs: 700, bottomDurationMs: 700 };
const PORTALS = new Set(["admin", "client", "workforce"]);

async function authorised(portal: string) {
  const session = await getServerSession();
  if (!session) return { session: null, error: NextResponse.json({ error: "Authentication required." }, { status: 401 }) };
  if (!PORTALS.has(portal)) return { session, error: NextResponse.json({ error: "Invalid portal." }, { status: 400 }) };
  if (portal === "client" && session.user.accountType !== "client") return { session, error: NextResponse.json({ error: "Client account required." }, { status: 403 }) };
  if (portal !== "client" && session.user.accountType !== "staff") return { session, error: NextResponse.json({ error: "Staff account required." }, { status: 403 }) };
  if (portal === "workforce") {
    await connectToDatabase();
    const employee = await EmployeeProfile.exists({ userId: session.user._id, employmentStatus: { $in: ["active", "onboarding", "on_leave"] } });
    if (!employee) return { session, error: NextResponse.json({ error: "Active workforce profile required." }, { status: 403 }) };
  }
  return { session, error: null };
}
function normalise(value: any) {
  return {
    topDurationMs: Math.min(5000, Math.max(150, Number(value?.topDurationMs) || DEFAULTS.topDurationMs)),
    bottomDurationMs: Math.min(5000, Math.max(150, Number(value?.bottomDurationMs) || DEFAULTS.bottomDurationMs)),
  };
}
export async function GET(request: NextRequest) {
  const portal = request.nextUrl.searchParams.get("portal") || "";
  const auth = await authorised(portal);
  if (auth.error || !auth.session) return auth.error!;
  await connectToDatabase();
  const user = await User.findById(auth.session.user._id).select("portalPreferences").lean();
  const preferences = user?.portalPreferences as Record<string, any> | undefined;
  return NextResponse.json({ settings: normalise(preferences?.scrollNavigation?.[portal]) });
}
export async function PATCH(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const portal = String(body.portal || "");
  const auth = await authorised(portal);
  if (auth.error || !auth.session) return auth.error!;
  const top = Number(body.topDurationMs), bottom = Number(body.bottomDurationMs);
  if (!Number.isFinite(top) || !Number.isFinite(bottom) || top < 150 || top > 5000 || bottom < 150 || bottom > 5000) {
    return NextResponse.json({ error: "Scroll durations must be between 150 and 5,000 milliseconds." }, { status: 400 });
  }
  await connectToDatabase();
  const settings = { topDurationMs: Math.round(top), bottomDurationMs: Math.round(bottom) };
  await User.updateOne({ _id: auth.session.user._id }, { $set: { ["portalPreferences.scrollNavigation." + portal]: settings } });
  return NextResponse.json({ settings });
}
