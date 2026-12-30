import { Schema, model, models, Document, Model, Types } from "mongoose";

export type AIChatbotScope = "public" | "client" | "admin" | "workforce";
export interface IAIChatbotFallback {
  providerId: Types.ObjectId;
  modelName: string;
}
const FallbackSchema = new Schema<IAIChatbotFallback>({
  providerId: { type: Schema.Types.ObjectId, ref: "AIProvider", required: true },
  modelName: { type: String, required: true, maxlength: 120 },
}, { _id: false });
export interface IAIChatbotConfig extends Document {
  scope: AIChatbotScope;
  providerId: Types.ObjectId;
  modelName: string;
  fallbacks: IAIChatbotFallback[];
  /** Legacy fields retained for existing database documents during migration. */
  fallbackProviderId?: Types.ObjectId;
  fallbackModelName?: string;
  enabled: boolean;
  welcomeMessage: string;
  memoryText: string;
  sharedMemoryText?: string;
  retentionDays: number;
  updatedBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}
const ConfigSchema = new Schema<IAIChatbotConfig>({
  scope: { type: String, enum: ["public","client","admin","workforce"], required: true, unique: true },
  providerId: { type: Schema.Types.ObjectId, ref: "AIProvider", required: true },
  modelName: { type: String, required: true, maxlength: 120 },
  fallbacks: { type: [FallbackSchema], default: [] },
  fallbackProviderId: { type: Schema.Types.ObjectId, ref: "AIProvider" },
  fallbackModelName: { type: String, maxlength: 120 },
  enabled: { type: Boolean, default: false },
  welcomeMessage: { type: String, default: "Hello. How can I help?", maxlength: 300 },
  memoryText: { type: String, default: "", maxlength: 20000 },
  sharedMemoryText: { type: String, default: "", maxlength: 20000 },
  retentionDays: { type: Number, default: 90, min: 7, max: 90 },
  updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });

export interface IAIChatMessage {
  messageId: string;
  role: "user" | "assistant";
  content: string;
  inputTokens: number;
  outputTokens: number;
  feedback?: "helpful" | "unhelpful";
  sources?: string[];
  createdAt: Date;
  retryState?: "pending" | "processing" | "completed" | "failed";
  retryAttempts?: number;
  retryUpdatedAt?: Date;
}
const MessageSchema = new Schema<IAIChatMessage>({
  messageId: { type: String, required: true, maxlength: 80 },
  role: { type: String, enum: ["user","assistant"], required: true },
  content: { type: String, required: true, maxlength: 8000 },
  inputTokens: { type: Number, default: 0, min: 0 },
  outputTokens: { type: Number, default: 0, min: 0 },
  feedback: { type: String, enum: ["helpful","unhelpful"] },
  sources: { type: [String], default: [], validate: [(v: string[]) => v.length <= 20, "Maximum 20 source references"] },
  createdAt: { type: Date, default: Date.now, required: true },
  retryState: { type: String, enum: ["pending", "processing", "completed", "failed"] },
  retryAttempts: { type: Number, default: 0, min: 0, max: 10 },
  retryUpdatedAt: Date,
}, { _id: false });
export interface IAIChatSession extends Document {
  scope: AIChatbotScope;
  ownerId?: Types.ObjectId;
  publicTokenHash?: string;
  messages: IAIChatMessage[];
  dailyDate: string;
  dailyRequests: number;
  dailyTokens: number;
  createdAt: Date;
  updatedAt: Date;
}
const SessionSchema = new Schema<IAIChatSession>({
  scope: { type: String, enum: ["public","client","admin","workforce"], required: true, index: true },
  ownerId: { type: Schema.Types.ObjectId, ref: "User", index: true },
  publicTokenHash: { type: String, select: false, index: true },
  messages: { type: [MessageSchema], default: [] },
  dailyDate: { type: String, default: "" },
  dailyRequests: { type: Number, default: 0, min: 0 },
  dailyTokens: { type: Number, default: 0, min: 0 },
}, { timestamps: true });
SessionSchema.index({ scope: 1, ownerId: 1, updatedAt: -1 });
// Chatbot-only inactivity retention; does not affect team messaging.
SessionSchema.index({ updatedAt: 1 }, { expireAfterSeconds: 7776000 });
const AIChatbotConfig: Model<IAIChatbotConfig> = models.AIChatbotConfig || model<IAIChatbotConfig>("AIChatbotConfig", ConfigSchema);
const AIChatSession: Model<IAIChatSession> = models.AIChatSession || model<IAIChatSession>("AIChatSession", SessionSchema);
export { AIChatbotConfig, AIChatSession };
