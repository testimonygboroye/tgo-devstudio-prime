import { Schema, model, models, Document, Types } from "mongoose";
import { cmsVersionPlugin } from "@/lib/cms/cmsVersionPlugin";
import type { Model } from "mongoose";

export interface IBookACallSettings extends Document {
  heading: string;
  description: string;
  calendlyUrl: string;
  lastUpdatedBy: Types.ObjectId;
  translations?: Map<string, Record<string, unknown>> | Record<string, Record<string, unknown>>;
  createdAt: Date;
  updatedAt: Date;
}

const BookACallSettingsSchema = new Schema<IBookACallSettings>(
  {
    heading: { type: String, required: true, trim: true, maxlength: 150 },
    description: { type: String, required: true, trim: true, maxlength: 300 },
    calendlyUrl: { type: String, required: true, trim: true },
    lastUpdatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    translations: {
      type: Map,
      of: new Schema(
        {
          heading: { type: String, trim: true, maxlength: 150 },
          description: { type: String, trim: true, maxlength: 300 },
        },
        { _id: false }
      ),
      default: {},
    },
  },
  { timestamps: true }
);

BookACallSettingsSchema.plugin(cmsVersionPlugin, { entityType: "contactSettings", singleton: true });
const BookACallSettings: Model<IBookACallSettings> =
  models.BookACallSettings || model<IBookACallSettings>("BookACallSettings", BookACallSettingsSchema);

export default BookACallSettings;
