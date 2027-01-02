import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { forbiddenResponse, requireContentPermission, unauthorizedResponse } from "@/lib/auth/authorize";
import CMSContentVersion from "@/models/CMSContentVersion";
import PageContent, { type PageContentType } from "@/models/PageContent";
import { PAGE_DEFAULTS } from "@/lib/constants/pageDefaults";
import { PAGE_CONTENT_VERSION } from "@/lib/constants/legalContent";
import { sanitizeBlogHtml } from "@/lib/sanitizeHtml";

export const dynamic = "force-dynamic";
const VALID_TYPES: PageContentType[] = ["about", "privacy-policy", "terms-of-service", "usage-policy", "accessibility", "data-deletion"];

interface RouteParams { params: Promise<{ type: string }> }

function actorName(session: { user: { name?: string | null; email?: string | null } }) {
  return session.user.name?.trim() || session.user.email?.trim() || "TGO administrator";
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  const session = await getAuthenticatedSession(request);
  if (!session) return unauthorizedResponse();
  if (!requireContentPermission(session, "pageContent", "edit")) return forbiddenResponse("You do not have permission to view CMS version history.");
  const { type } = await params;
  if (!VALID_TYPES.includes(type as PageContentType)) return NextResponse.json({ status: "error", message: "Invalid page type." }, { status: 400 });

  await connectToDatabase();
  const versions = await CMSContentVersion.find({ entityType: "page", entityKey: type })
    .sort({ createdAt: -1 }).limit(50).lean();
  return NextResponse.json({ status: "ok", versions }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  const session = await getAuthenticatedSession(request);
  if (!session) return unauthorizedResponse();
  if (!requireContentPermission(session, "pageContent", "edit")) return forbiddenResponse("You do not have permission to restore CMS versions.");
  const { type } = await params;
  if (!VALID_TYPES.includes(type as PageContentType)) return NextResponse.json({ status: "error", message: "Invalid page type." }, { status: 400 });

  let body: { versionId?: string };
  try { body = await request.json() as { versionId?: string }; }
  catch { return NextResponse.json({ status: "error", message: "A valid version ID is required." }, { status: 400 }); }
  if (!body.versionId || !Types.ObjectId.isValid(body.versionId)) return NextResponse.json({ status: "error", message: "A valid version ID is required." }, { status: 400 });

  await connectToDatabase();
  const target = await CMSContentVersion.findOne({ _id: body.versionId, entityType: "page", entityKey: type }).lean();
  if (!target || typeof target.snapshot?.title !== "string" || typeof target.snapshot?.content !== "string") {
    return NextResponse.json({ status: "error", message: "That version could not be found or is not restorable." }, { status: 404 });
  }

  const current = await PageContent.findOne({ type: type as PageContentType }).lean();
  if (current) {
    await CMSContentVersion.create({
      entityType: "page", entityKey: type,
      snapshot: { title: current.title, content: current.content, contentVersion: current.contentVersion, translations: current.translations },
      changeType: "save", note: "Automatic safety snapshot before restoring an earlier version.",
      actor: session.user._id, actorName: actorName(session),
    });
  }

  const restored = await PageContent.findOneAndUpdate(
    { type: type as PageContentType },
    { $set: { type, title: target.snapshot.title, content: sanitizeBlogHtml(target.snapshot.content), contentVersion: PAGE_CONTENT_VERSION, lastUpdatedBy: session.user._id, translations: target.snapshot.translations ?? {} } },
    { new: true, upsert: true, runValidators: true },
  ).lean();

  await CMSContentVersion.create({
    entityType: "page", entityKey: type,
    snapshot: { title: restored?.title, content: restored?.content, contentVersion: restored?.contentVersion, translations: restored?.translations },
    changeType: "restore", note: `Restored version from ${new Date(target.createdAt).toLocaleString("en-GB")}.`,
    actor: session.user._id, actorName: actorName(session),
  });
  revalidatePath(type === "about" ? "/about" : `/${type}`);
  return NextResponse.json({ status: "ok", page: restored, message: "The selected version has been restored. A safety snapshot of the previous content was retained." }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
