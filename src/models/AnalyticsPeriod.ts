import { Schema, model, models, type Document, type Model } from "mongoose";

export type AnalyticsSurface = "public" | "client" | "admin";
export interface IAnalyticsPeriod extends Document {
  periodKey: string;
  surface: AnalyticsSurface | "all";
  startedAt: Date;
  endedAt?: Date;
  status: "active" | "archived";
  archivedAt?: Date;
  archivedBy?: string;
  archiveReason?: "manual" | "scheduled";
  rolloverOperationKey?: string;
  reporting: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}
const S = new Schema<IAnalyticsPeriod>({
  periodKey: { type: String, required: true, unique: true, index: true },
  surface: { type: String, enum: ["all", "public", "client", "admin"], required: true, index: true },
  startedAt: { type: Date, required: true, index: true },
  endedAt: { type: Date, index: true },
  status: { type: String, enum: ["active", "archived"], default: "active", index: true },
  archivedAt: Date,
  archivedBy: String,
  archiveReason: { type: String, enum: ["manual", "scheduled"] },
  rolloverOperationKey: { type: String, sparse: true, unique: true, index: true },
  reporting: { type: Schema.Types.Mixed, default: () => ({}) },
}, { timestamps: true });
S.index({ surface: 1, status: 1, startedAt: -1 });
const M: Model<IAnalyticsPeriod> = models.AnalyticsPeriod || model<IAnalyticsPeriod>("AnalyticsPeriod", S);
export default M;
