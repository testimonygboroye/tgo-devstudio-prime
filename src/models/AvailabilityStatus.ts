import { Schema, model, models, Document, Types } from "mongoose";
import { cmsVersionPlugin } from "@/lib/cms/cmsVersionPlugin";
import type { Model } from "mongoose";

export type AvailabilityState = "accepting" | "limited" | "booked";

export interface IAvailabilityStatus extends Document {
  state: AvailabilityState;
  customMessage?: string;
  indicatorColor?: string;
  lastUpdatedBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const AvailabilityStatusSchema = new Schema<IAvailabilityStatus>(
  {
    state: { type: String, enum: ["accepting", "limited", "booked"], required: true, default: "accepting" },
    customMessage: { type: String, trim: true, maxlength: 150 },
    indicatorColor: {
      type: String,
      trim: true,
      default: "#22c55e",
      match: /^#[0-9a-fA-F]{6}$/,
    },
    lastUpdatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

AvailabilityStatusSchema.plugin(cmsVersionPlugin, { entityType: "availabilitySettings", singleton: true });
const AvailabilityStatus: Model<IAvailabilityStatus> =
  models.AvailabilityStatus || model<IAvailabilityStatus>("AvailabilityStatus", AvailabilityStatusSchema);

export default AvailabilityStatus;
