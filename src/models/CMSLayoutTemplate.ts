import { Schema, model, models, type Document, type Model, type Types } from "mongoose";
import { cmsVersionPlugin } from "@/lib/cms/cmsVersionPlugin";

export type CMSLayoutTemplateStatus = "draft" | "active" | "archived";
export interface ICMSLayoutTemplate extends Document {
  name: string;
  slug: string;
  pageType: "homepage" | "about" | "services" | "blog" | "case-study" | "landing" | "custom";
  description: string;
  sections: Array<{ key: string; type: string; label: string; required: boolean; settings: Record<string, unknown> }>;
  status: CMSLayoutTemplateStatus;
  createdBy: Types.ObjectId;
  lastUpdatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}
const SectionSchema = new Schema({
  key: { type: String, required: true, trim: true, maxlength: 100 },
  type: { type: String, required: true, trim: true, maxlength: 80 },
  label: { type: String, required: true, trim: true, maxlength: 120 },
  required: { type: Boolean, default: false },
  settings: { type: Schema.Types.Mixed, default: {} },
}, { _id: false });
const CMSLayoutTemplateSchema = new Schema<ICMSLayoutTemplate>({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 140 },
  pageType: { type: String, enum: ["homepage","about","services","blog","case-study","landing","custom"], required: true, index: true },
  description: { type: String, default: "", maxlength: 3000 },
  sections: { type: [SectionSchema], default: [] },
  status: { type: String, enum: ["draft","active","archived"], default: "draft", index: true },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  lastUpdatedBy: { type: Schema.Types.ObjectId, ref: "User" },
}, { timestamps: true });
CMSLayoutTemplateSchema.index({ slug: 1 }, { unique: true });
CMSLayoutTemplateSchema.plugin(cmsVersionPlugin, { entityType: "cmsTemplate", singleton: false });
const CMSLayoutTemplate: Model<ICMSLayoutTemplate> = models.CMSLayoutTemplate || model<ICMSLayoutTemplate>("CMSLayoutTemplate", CMSLayoutTemplateSchema);
export default CMSLayoutTemplate;
