import { Schema, model, models, type Document, type Model } from "mongoose";
export interface IWebsiteAccessControl extends Document {
  key: string;
  mode: "legacy" | "locked" | "unlocked";
  changedAt: Date;
  changedBy?: string;
  operationId?: string;
}
const S = new Schema<IWebsiteAccessControl>({
  key: { type: String, default: "global", unique: true, immutable: true },
  mode: { type: String, enum: ["legacy", "locked", "unlocked"], default: "legacy", index: true },
  changedAt: { type: Date, default: Date.now },
  changedBy: String,
  operationId: String,
}, { timestamps: true });
const M: Model<IWebsiteAccessControl> = models.WebsiteAccessControl || model<IWebsiteAccessControl>("WebsiteAccessControl", S);
export default M;
