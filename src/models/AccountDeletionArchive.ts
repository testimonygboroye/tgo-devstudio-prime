import { Schema, model, models, type Document, type Model, type Types } from "mongoose";
export interface IAccountDeletionArchive extends Document {
  originalUserId: Types.ObjectId; name: string; email: string; accountType: "staff" | "client"; roleId: Types.ObjectId;
  originalCreatedAt: Date; deletedAt: Date; deletedBy: string; relationshipSummary: Record<string, number>;
}
const S = new Schema<IAccountDeletionArchive>({
  originalUserId: { type: Schema.Types.ObjectId, required: true, unique: true, index: true },
  name: { type: String, required: true, maxlength: 180 },
  email: { type: String, required: true, lowercase: true, maxlength: 254 },
  accountType: { type: String, enum: ["staff", "client"], required: true },
  roleId: { type: Schema.Types.ObjectId, required: true },
  originalCreatedAt: { type: Date, required: true, default: Date.now },
  deletedAt: { type: Date, required: true, default: Date.now },
  deletedBy: { type: String, required: true },
  relationshipSummary: { type: Schema.Types.Mixed, default: () => ({}) },
}, { timestamps: true });
const M: Model<IAccountDeletionArchive> = models.AccountDeletionArchive || model<IAccountDeletionArchive>("AccountDeletionArchive", S);
export default M;
