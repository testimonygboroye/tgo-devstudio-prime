import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { forbiddenResponse, requireContentPermission, unauthorizedResponse } from "@/lib/auth/authorize";
import CMSLayoutTemplate from "@/models/CMSLayoutTemplate";

type Params = { params: Promise<{ id: string }> };
const PAGE_TYPES = ["homepage","about","services","blog","case-study","landing","custom"];
function validSections(value: unknown) {
  return Array.isArray(value) && value.length <= 50 && value.every((section) => section && typeof section === "object" && /^[A-Za-z0-9_-]{1,100}$/.test(String((section as Record<string,unknown>).key || "")) && String((section as Record<string,unknown>).type || "").length <= 80 && String((section as Record<string,unknown>).label || "").length <= 120);
}
export async function PATCH(request: NextRequest, { params }: Params) {
  const session = await getAuthenticatedSession(request);
  if (!session) return unauthorizedResponse();
  if (!requireContentPermission(session, "pageContent", "edit")) return forbiddenResponse("CMS template management is not permitted.");
  const { id } = await params;
  if (!Types.ObjectId.isValid(id)) return NextResponse.json({ status: "error", message: "Invalid template ID." }, { status: 400 });
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; } catch { return NextResponse.json({ status: "error", message: "Invalid template body." }, { status: 400 }); }
  const update: Record<string, unknown> = { lastUpdatedBy: session.user._id };
  if (body.name !== undefined) { const name = String(body.name).trim(); if (name.length < 2 || name.length > 120) return NextResponse.json({ status: "error", message: "Template name is invalid." }, { status: 400 }); update.name = name; }
  if (body.slug !== undefined) { const slug = String(body.slug).trim().toLowerCase(); if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 140) return NextResponse.json({ status: "error", message: "Template slug is invalid." }, { status: 400 }); update.slug = slug; }
  if (body.pageType !== undefined) { if (!PAGE_TYPES.includes(String(body.pageType))) return NextResponse.json({ status: "error", message: "Template page type is invalid." }, { status: 400 }); update.pageType = body.pageType; }
  if (body.description !== undefined) update.description = String(body.description).slice(0,3000);
  if (body.sections !== undefined) { if (!validSections(body.sections)) return NextResponse.json({ status: "error", message: "Template sections are invalid." }, { status: 400 }); update.sections = body.sections; }
  if (body.status !== undefined) { if (!["draft","active","archived"].includes(String(body.status))) return NextResponse.json({ status: "error", message: "Template status is invalid." }, { status: 400 }); update.status = body.status; }
  await connectToDatabase();
  const template = await CMSLayoutTemplate.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true });
  if (!template) return NextResponse.json({ status: "error", message: "CMS template not found." }, { status: 404 });
  return NextResponse.json({ status: "ok", template });
}
export async function DELETE(request: NextRequest, { params }: Params) {
  const session = await getAuthenticatedSession(request);
  if (!session) return unauthorizedResponse();
  if (!requireContentPermission(session, "pageContent", "edit")) return forbiddenResponse("CMS template management is not permitted.");
  const { id } = await params;
  if (!Types.ObjectId.isValid(id)) return NextResponse.json({ status: "error", message: "Invalid template ID." }, { status: 400 });
  await connectToDatabase();
  await CMSLayoutTemplate.findByIdAndUpdate(id, { $set: { lastUpdatedBy: session.user._id } });\n  const deleted = await CMSLayoutTemplate.findByIdAndDelete(id);
  if (!deleted) return NextResponse.json({ status: "error", message: "CMS template not found." }, { status: 404 });
  return NextResponse.json({ status: "ok", message: "CMS template deleted. Its previous version is recoverable from CMS Version Control." });
}
