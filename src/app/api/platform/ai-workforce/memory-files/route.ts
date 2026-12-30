import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/serverSession";
import { connectToDatabase } from "@/lib/db";
import cloudinary from "@/lib/cloudinary";
import { AIKnowledgeFile } from "@/models/AIKnowledge";
import { cleanupOrphanedCloudinaryUpload, safeErrorName } from "@/lib/aiMemoryUpload";
import { AIAgent } from "@/models/AIWorkforce";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const MAX_BYTES = 50 * 1024 * 1024;
const ALLOWED = new Set([
  "application/pdf", "text/plain", "text/markdown", "text/csv",
  "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint", "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "image/jpeg", "image/png", "image/webp", "image/gif",
  "audio/mpeg", "audio/mp4", "audio/wav", "audio/ogg", "audio/webm",
  "video/mp4", "video/webm", "video/quicktime"
]);
function allowed(session: { role?: { isFounderRole?: boolean; featurePermissions?: string[] } } | null) {
  return session?.role?.isFounderRole || session?.role?.featurePermissions?.some((p: string) => ["ai.workforce.manage", "ai.memory.manage", "founder.operations.manage"].includes(p));
}
function signedUrl(publicId: string, resourceType: string) {
  return cloudinary.url(publicId, { secure: true, type: "authenticated", sign_url: true, resource_type: resourceType, flags: "attachment" });
}
export async function GET(request: NextRequest) {
  const session = await getServerSession();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!allowed(session)) return NextResponse.json({ error: "AI memory management permission required." }, { status: 403 });
  await connectToDatabase();
  const key = request.nextUrl.searchParams.get("agentMemoryKey");
  const scope = key ? "agent" : "shared";
  const files = await AIKnowledgeFile.find({ active: true, scope, ...(key ? { agentMemoryKey: key } : {}) }).sort({ updatedAt: -1 }).limit(250).lean();
  const agents = scope === "shared" ? await AIAgent.find({ enabled: true }).select("name role department memoryKey").sort({ department: 1, name: 1 }).lean() : [];
  return NextResponse.json({ agents: agents.map(agent => ({ name: agent.name, role: agent.role, department: agent.department, memoryKey: agent.memoryKey || String(agent._id) })), files: files.map(file => ({ id: String(file._id), title: file.title, originalName: file.originalName, contentType: file.contentType, bytes: file.bytes, scope: file.scope, agentMemoryKey: file.agentMemoryKey, tags: file.tags, url: signedUrl(file.publicId, file.resourceType), createdAt: file.createdAt, updatedAt: file.updatedAt })) }, { headers: { "Cache-Control": "no-store" } });
}
export async function POST(request: NextRequest) {
  const session = await getServerSession();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!allowed(session)) return NextResponse.json({ error: "AI memory management permission required." }, { status: 403 });
  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Invalid upload form." }, { status: 400 });
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a memory file." }, { status: 400 });
  if (!ALLOWED.has(file.type)) return NextResponse.json({ error: "Unsupported file type. Upload a document, image, audio or video file." }, { status: 415 });
  if (file.size < 1 || file.size > MAX_BYTES) return NextResponse.json({ error: "Memory files must be between 1 byte and 50 MB." }, { status: 413 });
  const scope = form.get("scope") === "agent" ? "agent" : "shared";
  const agentMemoryKey = String(form.get("agentMemoryKey") || "").trim().slice(0, 300);
  if (scope === "agent" && !agentMemoryKey) return NextResponse.json({ error: "An individual AI memory identity is required for agent-scoped files." }, { status: 400 });
  const resourceType = file.type.startsWith("image/") ? "image" : file.type.startsWith("video/") || file.type.startsWith("audio/") ? "video" : "raw";
  const buffer = Buffer.from(await file.arrayBuffer());
  let uploadedPublicId: string | null = null;
  try {
    const uploaded = await new Promise<{ public_id: string }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream({ folder: "tgo-devstudio-prime/ai-knowledge", resource_type: resourceType, type: "authenticated", use_filename: false, unique_filename: true, context: { original_name: file.name.slice(0, 180) } }, (error, result) => {
        if (error || !result) return reject(error || new Error("Cloud media storage returned no result."));
        resolve({ public_id: result.public_id });
      });
      stream.end(buffer);
    });
    uploadedPublicId = uploaded.public_id;
    await connectToDatabase();
    const record = await AIKnowledgeFile.create({ title: String(form.get("title") || file.name).trim().slice(0, 180) || file.name, originalName: file.name.slice(0, 240), publicId: uploaded.public_id, resourceType, contentType: file.type, bytes: file.size, scope, ...(scope === "agent" ? { agentMemoryKey } : {}), tags: String(form.get("tags") || "").split(",").map(tag => tag.trim()).filter(Boolean).slice(0, 30), createdBy: String(session.user._id) });
    uploadedPublicId = null;
    return NextResponse.json({ status: "ok", file: { id: String(record._id), title: record.title, originalName: record.originalName, contentType: record.contentType, bytes: record.bytes, scope: record.scope, agentMemoryKey: record.agentMemoryKey, url: signedUrl(record.publicId, record.resourceType) } }, { status: 201 });
  } catch (error) {
    if (uploadedPublicId) {
      const cleaned = await cleanupOrphanedCloudinaryUpload(
        uploadedPublicId,
        resourceType,
        (publicId, options) => cloudinary.uploader.destroy(publicId, options),
      );
      if (!cleaned) console.error("[AI memory file upload cleanup]", { resourceType, cleanupFailed: true });
    }
    console.error("[AI memory file upload]", { errorName: safeErrorName(error) });
    return NextResponse.json({ error: "The memory file could not be stored. Check Cloudinary configuration and retry." }, { status: 502 });
  }
}
export async function DELETE(request: NextRequest) {
  const session = await getServerSession();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!allowed(session)) return NextResponse.json({ error: "AI memory management permission required." }, { status: 403 });
  const body = await request.json().catch(() => null);
  if (typeof body?.id !== "string") return NextResponse.json({ error: "Memory file ID is required." }, { status: 400 });
  await connectToDatabase();
  const file = await AIKnowledgeFile.findById(body.id);
  if (!file || !file.active) return NextResponse.json({ error: "Memory file not found." }, { status: 404 });
  try {
    await cloudinary.uploader.destroy(file.publicId, { resource_type: file.resourceType, type: "authenticated", invalidate: true });
    file.active = false;
    await file.save();
    return NextResponse.json({ status: "deleted" });
  } catch (error) {
    console.error("[AI memory file delete]", { errorName: safeErrorName(error) });
    return NextResponse.json({ error: "The memory file could not be removed from secure storage." }, { status: 502 });
  }
}
