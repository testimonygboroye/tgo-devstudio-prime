import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { unauthorizedResponse, forbiddenResponse, requireAnyContentPermission } from "@/lib/auth/authorize";
import MediaCollection from "@/models/MediaCollection";
import MediaAsset from "@/models/MediaAsset";
import LaunchSettings from "@/models/LaunchSettings";
import cloudinary from "@/lib/cloudinary";

export async function POST(request: NextRequest) {
  const session = await getAuthenticatedSession(request);
  if (!session) return unauthorizedResponse();
  if (!session.role.isFounderRole && !session.role.canManageUsers && !requireAnyContentPermission(session, "homeSettings")) return forbiddenResponse("You do not have permission to archive media.");
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; } catch { return NextResponse.json({ status: "error", message: "Invalid request body." }, { status: 400 }); }
  const publicId = String(body.publicId || "");
  const resourceType = body.resourceType === "video" ? "video" : "image";
  if (!publicId.startsWith("tgo-devstudio-prime/") || publicId.length > 500) return NextResponse.json({ status: "error", message: "Only media owned by the TGO media library can be archived here." }, { status: 400 });

  try {
    await connectToDatabase();
    let asset = await MediaAsset.findOne({ publicId });
    if (!asset) {
      const remote = await cloudinary.api.resource(publicId, { resource_type: resourceType });
      asset = await MediaAsset.create({ publicId, url: remote.secure_url, resourceType, format: remote.format || "", bytes: Number(remote.bytes || 0), folder: String(remote.folder || ""), status: "active", uploadedBy: session.user._id });
    }
    if (asset.status === "deleted") return NextResponse.json({ status: "ok", message: "This media asset is already archived.", assetId: String(asset._id) });
    await MediaAsset.findOneAndUpdate({ _id: asset._id, status: { $in: ["active", "replaced"] } }, { $set: { status: "deleted", deletedAt: new Date(), uploadedBy: asset.uploadedBy || session.user._id } }, { new: true });
    const refs = await MediaCollection.updateMany({}, { $pull: { items: { publicId } } });
    const legacy = await LaunchSettings.findOne();
    if (legacy) {
      for (const field of ["videoUrl", "flyerUrl", "afterLaunchVideoUrl", "afterLaunchFlyerUrl"] as const) {
        if (typeof legacy[field] === "string" && legacy[field].includes(publicId)) legacy[field] = "";
      }
      await legacy.save();
    }
    return NextResponse.json({ status: "ok", message: "Media asset moved to the recoverable archive. The Cloudinary original is retained, and collection and launch-setting changes have version snapshots.", assetId: String(asset._id), updatedCollections: refs.modifiedCount });
  } catch (error) {
    console.error("[Media archive]", error);
    return NextResponse.json({ status: "error", message: "Asset archiving or reference cleanup failed. The original Cloudinary file was not intentionally destroyed." }, { status: 502 });
  }
}
