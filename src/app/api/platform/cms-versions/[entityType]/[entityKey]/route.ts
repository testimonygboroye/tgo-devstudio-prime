import { NextRequest, NextResponse } from "next/server";
import { Types, type Model } from "mongoose";
import { revalidatePath, revalidateTag } from "next/cache";
import { connectToDatabase } from "@/lib/db";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { forbiddenResponse, requireContentPermission, unauthorizedResponse } from "@/lib/auth/authorize";
import CMSContentVersion from "@/models/CMSContentVersion";
import { writePlatformAuditEvent } from "@/lib/platform/audit";
import HomeSettings from "@/models/HomeSettings";
import PageContent from "@/models/PageContent";
import PublicSiteSettings from "@/models/PublicSiteSettings";
import AboutSettings from "@/models/AboutSettings";
import PlatformExperienceSettings from "@/models/PlatformExperienceSettings";
import BlogPost from "@/models/BlogPost";
import Project from "@/models/Project";
import Service from "@/models/Service";
import TeamMember from "@/models/TeamMember";
import Review from "@/models/Review";
import ProcessStep from "@/models/ProcessStep";
import JobOpening from "@/models/JobOpening";
import PublicPageContent from "@/models/PublicPageContent";
import MediaCollection from "@/models/MediaCollection";
import MediaAsset from "@/models/MediaAsset";
import ProjectTemplate from "@/models/ProjectTemplate";
import CMSLayoutTemplate from "@/models/CMSLayoutTemplate";
import FaqItem from "@/models/FaqItem";
import HelpArticle from "@/models/HelpArticle";
import StackItem from "@/models/StackItem";
import BookACallSettings from "@/models/BookACallSettings";
import AvailabilityStatus from "@/models/AvailabilityStatus";
import LaunchSettings from "@/models/LaunchSettings";

export const dynamic = "force-dynamic";
type RouteParams = { params: Promise<{ entityType: string; entityKey: string }> };
type RecordValue = Record<string, unknown>;
type ResourceConfig = { model: Model<RecordValue>; singleton?: boolean; fields?: string[]; translation?: boolean; entityKeyField?: string; revalidate?: string[] };

const publicSiteBrandFields = ["brandName","brandDescriptor","logoUrl","logoAlt","brandPrimaryColor","brandSecondaryColor","brandSecondaryAccentColor","brandAccentColor","brandAccentSoftColor","brandTextColor","brandHeadingFont","brandBodyFont"];
const publicSiteHeaderFields = ["announcementEnabled","announcementText","headerCtaLabel","headerCtaHref","clientPortalLabel","clientPortalHref"];
const publicSiteFooterFields = ["footerTagline","footerAddress","footerSections","socialLinks","clientPortalSocialLinks","copyrightText"];
const publicSiteNavigationFields = ["navigationGroups"];
const publicSiteSeoFields = ["siteTitle","siteDescription","faviconUrl","openGraphImageUrl"];

const resources: Record<string, ResourceConfig> = {
  homepageSettings: { model: HomeSettings as unknown as Model<RecordValue>, singleton: true, revalidate: ["/"] },
  globalBranding: { model: PublicSiteSettings as unknown as Model<RecordValue>, singleton: true, fields: publicSiteBrandFields, revalidate: ["/"] },
  header: { model: PublicSiteSettings as unknown as Model<RecordValue>, singleton: true, fields: publicSiteHeaderFields, revalidate: ["/"] },
  footer: { model: PublicSiteSettings as unknown as Model<RecordValue>, singleton: true, fields: publicSiteFooterFields, revalidate: ["/"] },
  navigation: { model: PublicSiteSettings as unknown as Model<RecordValue>, singleton: true, fields: publicSiteNavigationFields, revalidate: ["/"] },
  seoSettings: { model: PublicSiteSettings as unknown as Model<RecordValue>, singleton: true, fields: publicSiteSeoFields, revalidate: ["/"] },
  aboutSettings: { model: AboutSettings as unknown as Model<RecordValue>, singleton: true, revalidate: ["/about"] },
  contactSettings: { model: PublicSiteSettings as unknown as Model<RecordValue>, singleton: true, fields: ["contactEmail","contactPhone"], revalidate: ["/contact"] },
  bookingSettings: { model: BookACallSettings as unknown as Model<RecordValue>, singleton: true, revalidate: ["/contact"] },
  themeSettings: { model: PlatformExperienceSettings as unknown as Model<RecordValue>, singleton: true },
  homepageSettingsTranslation: { model: HomeSettings as unknown as Model<RecordValue>, translation: true, revalidate: ["/"] },
  blogPostTranslation: { model: BlogPost as unknown as Model<RecordValue>, translation: true, revalidate: ["/blog"] },
  caseStudyTranslation: { model: Project as unknown as Model<RecordValue>, translation: true, revalidate: ["/portfolio"] },
  serviceTranslation: { model: Service as unknown as Model<RecordValue>, translation: true, revalidate: ["/services"] },
  aboutSettingsTranslation: { model: AboutSettings as unknown as Model<RecordValue>, translation: true, revalidate: ["/about"] },
  page: { model: PageContent as unknown as Model<RecordValue>, entityKeyField: "type", revalidate: ["/about","/privacy-policy","/terms-of-service","/usage-policy","/accessibility","/data-deletion"] },
  pageTranslation: { model: PageContent as unknown as Model<RecordValue>, translation: true, revalidate: ["/about","/privacy-policy","/terms-of-service","/usage-policy","/accessibility","/data-deletion"] },
  teamMemberTranslation: { model: TeamMember as unknown as Model<RecordValue>, translation: true, revalidate: ["/team"] },
  testimonialTranslation: { model: Review as unknown as Model<RecordValue>, translation: true, revalidate: ["/reviews"] },
  processStepTranslation: { model: ProcessStep as unknown as Model<RecordValue>, translation: true, revalidate: ["/"] },
  blogPost: { model: BlogPost as unknown as Model<RecordValue>, revalidate: ["/blog"] },
  caseStudy: { model: Project as unknown as Model<RecordValue>, revalidate: ["/portfolio"] },
  service: { model: Service as unknown as Model<RecordValue>, revalidate: ["/services"] },
  teamMember: { model: TeamMember as unknown as Model<RecordValue>, revalidate: ["/team"] },
  testimonial: { model: Review as unknown as Model<RecordValue>, revalidate: ["/reviews"] },
  processStep: { model: ProcessStep as unknown as Model<RecordValue>, revalidate: ["/"] },
  jobOpening: { model: JobOpening as unknown as Model<RecordValue>, revalidate: ["/careers"] },
  jobOpeningTranslation: { model: JobOpening as unknown as Model<RecordValue>, translation: true, revalidate: ["/careers"] },
  customPageSection: { model: PublicPageContent as unknown as Model<RecordValue>, revalidate: ["/"] },
  mediaCollection: { model: MediaCollection as unknown as Model<RecordValue>, revalidate: ["/"] },
  mediaAsset: { model: MediaAsset as unknown as Model<RecordValue> },
  cmsTemplate: { model: CMSLayoutTemplate as unknown as Model<RecordValue> },
  projectWorkflowTemplate: { model: ProjectTemplate as unknown as Model<RecordValue> },
  faqItem: { model: FaqItem as unknown as Model<RecordValue>, revalidate: ["/faq"] },
  faqItemTranslation: { model: FaqItem as unknown as Model<RecordValue>, translation: true, revalidate: ["/faq"] },
  helpArticle: { model: HelpArticle as unknown as Model<RecordValue> },
  helpArticleTranslation: { model: HelpArticle as unknown as Model<RecordValue>, translation: true },
  stackItem: { model: StackItem as unknown as Model<RecordValue>, revalidate: ["/stack"] },
  stackItemTranslation: { model: StackItem as unknown as Model<RecordValue>, translation: true, revalidate: ["/stack"] },
  availabilitySettings: { model: AvailabilityStatus as unknown as Model<RecordValue> },
  launchSettings: { model: LaunchSettings as unknown as Model<RecordValue>, singleton: true, revalidate: ["/"] },
};

function versionExpiry() {
  const retentionDays = Math.max(0, Number(process.env.CMS_VERSION_RETENTION_DAYS || 0));
  return retentionDays > 0 ? new Date(Date.now() + retentionDays * 86400000) : null;
}
function actorName(session: { user: { name?: string | null; email?: string | null } }) {
  return session.user.name?.trim() || session.user.email?.trim() || "TGO administrator";
}
function snapshotOf(value: unknown, fields?: string[]): RecordValue {
  const source = value && typeof value === "object" && "toObject" in value
    ? (value as { toObject: (options?: unknown) => RecordValue }).toObject({ depopulate: true, flattenMaps: true })
    : JSON.parse(JSON.stringify(value)) as RecordValue;
  if (!fields) return source;
  const projected: RecordValue = {};
  for (const key of ["_id","key","createdBy","lastUpdatedBy","createdAt","updatedAt","__v",...fields]) {
    if (source[key] !== undefined) projected[key] = source[key];
  }
  return projected;
}
function translationKey(key: string) {
  const [id, language, ...extra] = key.split(":");
  if (extra.length || !Types.ObjectId.isValid(id) || !/^[A-Za-z0-9-]{2,16}$/.test(language || "")) return null;
  return { id, language };
}
async function currentRecord(config: ResourceConfig, entityKey: string) {
  if (config.translation) {
    const parsed = translationKey(entityKey);
    return parsed ? config.model.findById(parsed.id) : null;
  }
  return config.singleton
    ? config.model.findOne(config.model.modelName === "PlatformExperienceSettings" ? { key: "global" } : {})
    : config.entityKeyField
      ? config.model.findOne({ [config.entityKeyField]: entityKey })
      : config.model.findById(entityKey);
}
async function currentSnapshot(config: ResourceConfig, entityKey: string) {
  const current = await currentRecord(config, entityKey);
  if (!current) return null;
  if (config.translation) {
    const parsed = translationKey(entityKey);
    if (!parsed) return null;
    const raw = snapshotOf(current);
    const translations = raw.translations && typeof raw.translations === "object" ? raw.translations as Record<string, unknown> : {};
    if (translations[parsed.language] === undefined) return null;
    return { _id: parsed.id, language: parsed.language, translation: translations[parsed.language], __versionEntityKey: entityKey };
  }
  return snapshotOf(current, config.fields);
}
function validKey(config: ResourceConfig, key: string) {
  if (config.translation) return Boolean(translationKey(key));
  if (config.singleton) return key === "global";
  if (config.entityKeyField) return ["about","privacy-policy","terms-of-service","usage-policy","accessibility","data-deletion"].includes(key);
  return Types.ObjectId.isValid(key);
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  const session = await getAuthenticatedSession(request);
  if (!session) return unauthorizedResponse();
  if (!requireContentPermission(session, "pageContent", "edit")) return forbiddenResponse("CMS version history access is not permitted.");
  const { entityType, entityKey } = await params;
  const config = resources[entityType];
  if (!config || !validKey(config, entityKey)) return NextResponse.json({ status: "error", message: "Unknown CMS resource or invalid resource key." }, { status: 400 });
  await connectToDatabase();
  const versions = await CMSContentVersion.find({ entityType, entityKey }).sort({ createdAt: -1 }).limit(100).lean();
  const current = await currentSnapshot(config, entityKey);
  const previewId = request.nextUrl.searchParams.get("preview");
  const preview = previewId && Types.ObjectId.isValid(previewId)
    ? await CMSContentVersion.findOne({ _id: previewId, entityType, entityKey }).lean()
    : null;
  return NextResponse.json({ status: "ok", entityType, entityKey, current, versions, preview: preview ? { version: preview, current, target: snapshotOf(preview.snapshot, config.fields) } : null }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  const session = await getAuthenticatedSession(request);
  if (!session) return unauthorizedResponse();
  if (!requireContentPermission(session, "pageContent", "edit")) return forbiddenResponse("CMS version management is not permitted.");
  const { entityType, entityKey } = await params;
  const config = resources[entityType];
  if (!config || !validKey(config, entityKey)) return NextResponse.json({ status: "error", message: "Unknown CMS resource or invalid resource key." }, { status: 400 });
  let body: { action?: string; versionId?: string; confirmation?: string; description?: string };
  try { body = await request.json() as typeof body; } catch { return NextResponse.json({ status: "error", message: "Invalid request body." }, { status: 400 }); }
  await connectToDatabase();

  if (body.action === "snapshot") {
    const current = await currentSnapshot(config, entityKey);
    if (!current) return NextResponse.json({ status: "error", message: "The CMS resource does not exist." }, { status: 404 });
    const version = await CMSContentVersion.create({ entityType, entityKey, snapshot: current, changeType: "save", note: (body.description || "Manual snapshot").slice(0, 300), actor: session.user._id, actorName: actorName(session), deleted: false, expiresAt: versionExpiry() });
    return NextResponse.json({ status: "ok", version }, { status: 201 });
  }

  if (body.action !== "restore" || !body.versionId || !Types.ObjectId.isValid(body.versionId)) return NextResponse.json({ status: "error", message: "Choose a valid version and action." }, { status: 400 });
  if (body.confirmation !== "RESTORE") return NextResponse.json({ status: "error", message: "Type RESTORE to confirm this operation." }, { status: 400 });
  const target = await CMSContentVersion.findOne({ _id: body.versionId, entityType, entityKey }).lean();
  if (!target) return NextResponse.json({ status: "error", message: "The selected version does not belong to this resource." }, { status: 404 });

  const current = await currentRecord(config, entityKey);
  const currentVersionSnapshot = await currentSnapshot(config, entityKey);
  if (currentVersionSnapshot) await CMSContentVersion.create({ entityType, entityKey, snapshot: currentVersionSnapshot, changeType: "save", note: "Automatic safety snapshot before restoration.", actor: session.user._id, actorName: actorName(session), deleted: false, expiresAt: versionExpiry() });

  const restoreSnapshot = snapshotOf(target.snapshot, config.fields);
  const payload: RecordValue = { ...restoreSnapshot };
  delete payload._id; delete payload.__v; delete payload.createdAt; delete payload.updatedAt;
  payload.lastUpdatedBy = session.user._id;
  let restored: unknown;
  if (config.translation) {
    const parsed = translationKey(entityKey);
    if (!parsed) return NextResponse.json({ status: "error", message: "Invalid language-specific resource key." }, { status: 400 });
    restored = await config.model.findByIdAndUpdate(parsed.id, { $set: { ["translations." + parsed.language]: restoreSnapshot.translation, lastUpdatedBy: session.user._id } }, { new: true, runValidators: true });
  } else if (config.singleton) {
    const filter = config.model.modelName === "PlatformExperienceSettings" ? { key: "global" } : config.model.modelName === "MediaCollection" ? { key: entityKey } : {};
    restored = await config.model.findOneAndUpdate(filter, { $set: payload }, { new: true, upsert: true, runValidators: true });
  } else if (config.entityKeyField) {
    if (target.deleted && !current) {
      if (String(restoreSnapshot[config.entityKeyField]) !== entityKey || !restoreSnapshot._id) {
        return NextResponse.json({ status: "error", message: "The deleted snapshot does not match this resource." }, { status: 409 });
      }
      restored = await config.model.create({ ...payload, _id: restoreSnapshot._id });
    } else {
      restored = await config.model.findOneAndUpdate({ [config.entityKeyField]: entityKey }, { $set: payload }, { new: true, runValidators: true });
    }
  } else if (target.deleted && !current) {
    if (!restoreSnapshot._id || String(restoreSnapshot._id) !== entityKey) return NextResponse.json({ status: "error", message: "The deleted snapshot does not match this resource." }, { status: 409 });
    restored = await config.model.create({ ...payload, _id: restoreSnapshot._id });
  } else {
    restored = await config.model.findByIdAndUpdate(entityKey, { $set: payload }, { new: true, runValidators: true });
  }
  if (!restored) return NextResponse.json({ status: "error", message: "The CMS resource could not be restored." }, { status: 404 });
  await CMSContentVersion.create({ entityType, entityKey, snapshot: (await currentSnapshot(config, entityKey)) || snapshotOf(restored, config.fields), changeType: "restore", note: (body.description || "Restored selected CMS version").slice(0, 300), actor: session.user._id, actorName: actorName(session), deleted: false, expiresAt: versionExpiry() });
  await writePlatformAuditEvent({ actorType: "human", actorId: String(session.user._id), actorLabel: actorName(session), action: "cms.version.restored", module: "cms", targetType: entityType, targetId: entityKey, outcome: "success", metadata: { versionId: String(target._id), description: (body.description || "Restored selected CMS version").slice(0, 300), restoredDeletedContent: Boolean(target.deleted) } });
  if (config.model.modelName === "PublicSiteSettings") revalidateTag("public-site-settings", { expire: 0 });
  for (const path of config.revalidate || []) revalidatePath(path);
  return NextResponse.json({ status: "ok", resource: (await currentSnapshot(config, entityKey)) || snapshotOf(restored, config.fields), message: "The selected version has been restored. A safety snapshot and restoration audit record were retained." }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
