import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/serverSession";
import { connectToDatabase } from "@/lib/db";
import PlatformExperienceSettings, {
  DEFAULT_PORTAL_SCROLL_SETTINGS,
  type ScrollPortal,
} from "@/models/PlatformExperienceSettings";

export const dynamic = "force-dynamic";

const PORTALS = new Set<ScrollPortal>(["public", "admin", "client", "workforce"]);
const MIN_DURATION_MS = 150;
const MAX_DURATION_MS = 6000;

export async function GET() {
  await connectToDatabase();
  const saved = await PlatformExperienceSettings.findOne({ key: "global" }).lean();
  const settings = saved?.scrollNavigation || DEFAULT_PORTAL_SCROLL_SETTINGS;
  const response = NextResponse.json({ scrollNavigation: settings });
  response.headers.set("Cache-Control", "public, max-age=30, stale-while-revalidate=120");
  return response;
}

export async function PATCH(request: NextRequest) {
  const session = await getServerSession();
  if (!session?.role?.isFounderRole) {
    return NextResponse.json({ error: "Founder access is required to change site-wide experience settings." }, { status: 403 });
  }

  let body: {
    portal?: unknown;
    topDurationMs?: unknown;
    bottomDurationMs?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const portal = String(body.portal || "") as ScrollPortal;
  const topDurationMs = Number(body.topDurationMs);
  const bottomDurationMs = Number(body.bottomDurationMs);

  if (!PORTALS.has(portal)) {
    return NextResponse.json({ error: "Select a valid TGO portal." }, { status: 400 });
  }
  if (
    !Number.isInteger(topDurationMs) ||
    !Number.isInteger(bottomDurationMs) ||
    topDurationMs < MIN_DURATION_MS ||
    topDurationMs > MAX_DURATION_MS ||
    bottomDurationMs < MIN_DURATION_MS ||
    bottomDurationMs > MAX_DURATION_MS
  ) {
    return NextResponse.json(
      { error: `Scroll durations must be whole milliseconds between ${MIN_DURATION_MS} and ${MAX_DURATION_MS}.` },
      { status: 400 },
    );
  }

  await connectToDatabase();
  const saved = await PlatformExperienceSettings.findOneAndUpdate(
    { key: "global" },
    {
      $set: {
        [`scrollNavigation.${portal}.topDurationMs`]: topDurationMs,
        [`scrollNavigation.${portal}.bottomDurationMs`]: bottomDurationMs,
      },
      $setOnInsert: { key: "global" },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true },
  ).lean();

  return NextResponse.json({
    success: true,
    portal,
    settings: saved?.scrollNavigation?.[portal] || { topDurationMs, bottomDurationMs },
  });
}
