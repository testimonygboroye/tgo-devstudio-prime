import { Schema, model, models, Document, Model, Types } from "mongoose";

export interface IClientEnquiry extends Document {
  clientId: Types.ObjectId;
  organizationId?: Types.ObjectId;
  subject: string;
  message: string;
  category: "general" | "service" | "project" | "billing" | "support";
  status: "new" | "in_review" | "responded" | "closed";
  priority: "low" | "normal" | "high";
  assignedTo?: Types.ObjectId;
  response?: string;
  respondedAt?: Date;
  respondedBy?: Types.ObjectId;
  aiDraft?: { status: "generating" | "ready" | "failed" | "unavailable"; body: string; generatedAt: Date; provider?: string; model?: string; diagnostic?: string };
  createdAt: Date;
  updatedAt: Date;
}

const ClientEnquirySchema = new Schema<IClientEnquiry>({
  clientId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  organizationId: { type: Schema.Types.ObjectId, ref: "BusinessOrganization" },
  subject: { type: String, required: true, trim: true, maxlength: 180 },
  message: { type: String, required: true, trim: true, maxlength: 5000 },
  category: { type: String, enum: ["general", "service", "project", "billing", "support"], default: "general" },
  status: { type: String, enum: ["new", "in_review", "responded", "closed"], default: "new" },
  priority: { type: String, enum: ["low", "normal", "high"], default: "normal" },
  assignedTo: { type: Schema.Types.ObjectId, ref: "User" },
  response: { type: String, trim: true, maxlength: 5000 },
  respondedAt: { type: Date },
  respondedBy: { type: Schema.Types.ObjectId, ref: "User" },
  aiDraft: { status: { type: String, enum: ["generating", "ready", "failed", "unavailable"] }, body: { type: String, default: "", maxlength: 5000 }, generatedAt: Date, provider: { type: String, maxlength: 120 }, model: { type: String, maxlength: 120 }, diagnostic: { type: String, maxlength: 500 } },
}, { timestamps: true });

ClientEnquirySchema.index({ clientId: 1, createdAt: -1 });
ClientEnquirySchema.index({ status: 1, priority: 1, createdAt: -1 });

const ClientEnquiry: Model<IClientEnquiry> = models.ClientEnquiry || model<IClientEnquiry>("ClientEnquiry", ClientEnquirySchema);
export default ClientEnquiry;
