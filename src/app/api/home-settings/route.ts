import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import HomeSettings from "@/models/HomeSettings";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { unauthorizedResponse, forbiddenResponse, requireContentPermission } from "@/lib/auth/authorize";
import { HOME_DEFAULTS } from "@/lib/constants/pageDefaults";

const CONTENT_TYPE = "homeSettings";

export const dynamic = "force-dynamic";

const FIELDS = [
  "heroHeadline",
  "heroBackgroundImage",
  "heroTabletBackgroundImage",
  "heroMobileBackgroundImage",
  "heroDesktopImagePosition",
  "heroTabletImagePosition",
  "heroMobileImagePosition",
  "heroSubheadline",
  "primaryCtaLabel",
  "primaryCtaHref",
  "secondaryCtaLabel",
  "secondaryCtaHref",
  "caseStudiesLabel",
  "caseStudiesHeading",
  "servicesLabel",
  "servicesHeading",
  "processLabel",
  "processHeading",
  "teamLabel",
  "teamHeading",
  "testimonialsLabel",
  "testimonialsHeading",
  "blogLabel",
  "blogHeading",
  "careersLabel",
  "careersHeading",
  "careersNoRolesMessage",
  "finalCtaHeading",
  "finalCtaDescription",
  "finalCtaButtonLabel",
  "statOneValue",
  "statOneLabel",
  "statTwoValue",
  "statTwoLabel",
  "statThreeValue",
  "statThreeLabel",
];

export async function GET() {
  await connectToDatabase();
  const saved = await HomeSettings.findOne().lean();

  if (saved) {
    const merged = { ...HOME_DEFAULTS, ...saved };
    return NextResponse.json({ status: "ok", settings: merged, isDefault: false }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  }

  return NextResponse.json({ status: "ok", settings: HOME_DEFAULTS, isDefault: true }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}

export async function PUT(request: NextRequest) {
  const session = await getAuthenticatedSession(request);
  if (!session) {
    return unauthorizedResponse();
  }

  if (!requireContentPermission(session, CONTENT_TYPE, "edit")) {
    return forbiddenResponse("You do not have permission to edit homepage settings.");
  }

  const body = await request.json();

  const update: Record<string, string | number> = {};
  for (const field of FIELDS) {
    if (typeof body[field] === "string") update[field] = body[field].trim();
  }
  if (typeof body.heroBackgroundOpacity === "number" && Number.isFinite(body.heroBackgroundOpacity)) {
    update.heroBackgroundOpacity = Math.min(0.55, Math.max(0.05, body.heroBackgroundOpacity));
  }

  const requiredFields = [
    "heroHeadline",
    "heroSubheadline",
    "primaryCtaLabel",
    "primaryCtaHref",
    "secondaryCtaLabel",
    "secondaryCtaHref",
  ];
  for (const field of requiredFields) {
    if (!update[field]) {
      return NextResponse.json({ status: "error", message: `${field} is required.` }, { status: 400 });
    }
  }

  await connectToDatabase();

  const settings = await HomeSettings.findOneAndUpdate(
    {},
    { ...update, lastUpdatedBy: session.user._id },
    { returnDocument: "after", upsert: true }
  );

  return NextResponse.json({ status: "ok", settings }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
