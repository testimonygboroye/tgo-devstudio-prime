import { Schema, model, models, type Document, type Model } from "mongoose";
export type ScheduledOperationKind = "analytics_rollover" | "site_lock" | "site_unlock" | "account_deletion";
export interface IScheduledOperation extends Document {
  operationKey: string;
  kind: ScheduledOperationKind;
  status: "pending_confirmation" | "scheduled" | "processing" | "completed" | "cancelled" | "failed" | "expired";
  executeAt: Date;
  payload: Record<string, unknown>;
  createdBy: string;
  confirmedAt?: Date;
  confirmationTokenHash?: string;
  confirmationExpiresAt?: Date;
  confirmationUsedAt?: Date;
  processingStartedAt?: Date;
  completedAt?: Date;
  upcomingNotificationSentAt?: Date;
  cancelledAt?: Date;
  lastError?: string;
  attempts: number;
  result?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}
const S = new Schema<IScheduledOperation>({
  operationKey: { type: String, required: true, unique: true, index: true },
  kind: { type: String, enum: ["analytics_rollover", "site_lock", "site_unlock", "account_deletion"], required: true, index: true },
  status: { type: String, enum: ["pending_confirmation", "scheduled", "processing", "completed", "cancelled", "failed", "expired"], default: "pending_confirmation", index: true },
  executeAt: { type: Date, required: true, index: true },
  payload: { type: Schema.Types.Mixed, default: () => ({}) },
  createdBy: { type: String, required: true, index: true },
  confirmedAt: Date,
  confirmationTokenHash: { type: String, select: false },
  confirmationExpiresAt: Date,
  confirmationUsedAt: Date,
  processingStartedAt: Date,
  completedAt: Date,
  upcomingNotificationSentAt: Date,
  cancelledAt: Date,
  lastError: { type: String, maxlength: 1000 },
  attempts: { type: Number, default: 0 },
  result: { type: Schema.Types.Mixed, default: () => ({}) },
}, { timestamps: true });
S.index({ status: 1, executeAt: 1 });
const M: Model<IScheduledOperation> = models.ScheduledOperation || model<IScheduledOperation>("ScheduledOperation", S);
export default M;
