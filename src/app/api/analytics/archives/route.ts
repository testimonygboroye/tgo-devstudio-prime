import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { unauthorizedResponse, forbiddenResponse } from "@/lib/auth/authorize";
import AnalyticsPeriod from "@/models/AnalyticsPeriod";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  const session = await getAuthenticatedSession(request);
  if (!session) return unauthorizedResponse();
  if (!session.role.isFounderRole && !session.role.featurePermissions?.includes("founder.analytics.archive")) return forbiddenResponse("Analytics archive permission required.");
  await connectToDatabase();
  const surface = request.nextUrl.searchParams.get("surface");
  const filter: Record<string,unknown> = { status: "archived" };
  if (surface === "overall") filter.surface = "all";
  else if (["public","client","admin"].includes(surface || "")) filter.surface = surface;
  const archives = await AnalyticsPeriod.find(filter).sort({ archivedAt: -1 }).limit(250).lean();
  return NextResponse.json({ status:"ok", archives }, { headers: { "Cache-Control":"no-store" } });
}
