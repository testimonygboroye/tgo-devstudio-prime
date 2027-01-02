import { Schema, model, models, type Document, type Model, type Types } from "mongoose";
import { cmsVersionPlugin } from "@/lib/cms/cmsVersionPlugin";
export type MediaAssetStatus = "active" | "replaced" | "deleted";
export interface IMediaAsset extends Document {
  publicId: string; url: string; resourceType: "image" | "video" | "raw"; format: string;
  bytes: number; folder: string; status: MediaAssetStatus; uploadedBy?: Types.ObjectId;
  replacedBy?: string; replacesPublicId?: string; replacedAt?: Date; deletedAt?: Date;
  createdAt: Date; updatedAt: Date;
}
const MediaAssetSchema = new Schema<IMediaAsset>({
  publicId: { type: String, required: true, unique: true, trim: true, maxlength: 500 },
  url: { type: String, required: true, maxlength: 2000 },
  resourceType: { type: String, enum: ["image","video","raw"], required: true },
  format: { type: String, default: "", maxlength: 40 },
  bytes: { type: Number, min: 0, default: 0 },
  folder: { type: String, default: "", maxlength: 120 },
  status: { type: String, enum: ["active","replaced","deleted"], default: "active", index: true },
  uploadedBy: { type: Schema.Types.ObjectId, ref: "User" },
  replacedBy: { type: String, default: "" },
  replacesPublicId: { type: String, default: "" },
  replacedAt: Date,
  deletedAt: Date,
}, { timestamps: true });
MediaAssetSchema.plugin(cmsVersionPlugin, { entityType: "mediaAsset" });
const MediaAsset: Model<IMediaAsset> = models.MediaAsset || model<IMediaAsset>("MediaAsset", MediaAssetSchema);
export default MediaAsset;
