import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { forbiddenResponse, requireContentPermission, unauthorizedResponse } from "@/lib/auth/authorize";
import CMSLayoutTemplate, { type ICMSLayoutTemplate } from "@/models/CMSLayoutTemplate";

export const dynamic = "force-dynamic";
const PAGE_TYPES = ["homepage","about","services","blog","case-study","landing","custom"] as const;
function validSections(value: unknown) {
  return Array.isArray(value) && value.length <= 50 && value.every((section) => section && typeof section === "object" && /^[A-Za-z0-9_-]{1,100}$/.test(String((section as Record<string,unknown>).key || "")) && String((section as Record<string,unknown>).type || "").length <= 80 && String((section as Record<string,unknown>).label || "").length <= 120);
}
export async function GET(request: NextRequest) {
  const session = await getAuthenticatedSession(request);
  if (!session) return unauthorizedResponse();
  if (!requireContentPermission(session, "pageContent", "edit")) return forbiddenResponse("CMS template access is not permitted.");
  await connectToDatabase();
  const templates = await CMSLayoutTemplate.find({}).sort({ updatedAt: -1 }).limit(200).lean();
  return NextResponse.json({ status: "ok", templates }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
export async function POST(request: NextRequest) {
  const session = await getAuthenticatedSession(request);
  if (!session) return unauthorizedResponse();
  if (!requireContentPermission(session, "pageContent", "edit")) return forbiddenResponse("CMS template management is not permitted.");
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; } catch { return NextResponse.json({ status: "error", message: "Invalid template body." }, { status: 400 }); }
  const name = String(body.name || "").trim();
  const slug = String(body.slug || "").trim().toLowerCase();
  const pageType = String(body.pageType || "") as typeof PAGE_TYPES[number];
  if (name.length < 2 || name.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 140 || !PAGE_TYPES.includes(pageType) || !validSections(body.sections || [])) return NextResponse.json({ status: "error", message: "Provide a valid template name, slug, page type and section list (maximum 50 sections)." }, { status: 400 });
  await connectToDatabase();
  if (await CMSLayoutTemplate.exists({ slug })) return NextResponse.json({ status: "error", message: "A CMS template with this slug already exists." }, { status: 409 });
  const template = await CMSLayoutTemplate.create({ name, slug, pageType, description: String(body.description || "").slice(0,3000), sections: (body.sections || []) as ICMSLayoutTemplate["sections"], status: "draft", createdBy: session.user._id, lastUpdatedBy: session.user._id });
  return NextResponse.json({ status: "ok", template }, { status: 201 });
}
