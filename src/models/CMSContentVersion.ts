import { Schema, model, models, type Document, type Model, type Types } from "mongoose";

export type CMSVersionEntityType = string;
export type CMSVersionChangeType = "save" | "restore";

export interface ICMSContentVersion extends Document {
  entityType: CMSVersionEntityType;
  entityKey: string;
  snapshot: Record<string, unknown>;
  changeType: CMSVersionChangeType;
  note: string;
  actor?: Types.ObjectId | null;
  actorName: string;
  deleted?: boolean;\n  expiresAt?: Date | null;\n  createdAt: Date;
}

const CMSContentVersionSchema = new Schema<ICMSContentVersion>({
  entityType: { type: String, required: true, trim: true, maxlength: 80, index: true },
  entityKey: { type: String, required: true, trim: true, maxlength: 80, index: true },
  snapshot: { type: Schema.Types.Mixed, required: true },
  changeType: { type: String, enum: ["save", "restore"], required: true, default: "save" },
  note: { type: String, default: "", maxlength: 300 },
  actor: { type: Schema.Types.ObjectId, ref: "User", default: null },
  actorName: { type: String, default: "System", maxlength: 160 },
  deleted: { type: Boolean, default: false, index: true },
  expiresAt: { type: Date, default: null },
}, { timestamps: { createdAt: true, updatedAt: false } });

CMSContentVersionSchema.index({ entityType: 1, entityKey: 1, createdAt: -1 });
CMSContentVersionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, sparse: true });

const CMSContentVersion: Model<ICMSContentVersion> =
  models.CMSContentVersion || model<ICMSContentVersion>("CMSContentVersion", CMSContentVersionSchema);

export default CMSContentVersion;
