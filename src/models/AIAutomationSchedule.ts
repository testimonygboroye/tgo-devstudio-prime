import { Schema, model, models, type Model, type Document, type Types } from "mongoose";

export interface IAIAutomationSchedule extends Document {
  agentId: Types.ObjectId;
  createdBy: string;
  title: string;
  prompt: string;
  intervalMinutes: number;
  recurrenceUnit: "seconds" | "minutes" | "hours" | "days" | "weeks" | "months" | "years";
  recurrenceInterval: number;
  scheduleTime?: string;
  timezone?: string;
  enabled: boolean;
  reportingEnabled: boolean;
  nextRunAt: Date;
  lastRunAt?: Date;
  lastTaskId?: Types.ObjectId;
  lastError?: string;
}

const AIAutomationScheduleSchema = new Schema<IAIAutomationSchedule>({
  agentId: { type: Schema.Types.ObjectId, ref: "AIAgent", required: true, unique: true, index: true },
  createdBy: { type: String, required: true, maxlength: 100 },
  title: { type: String, required: true, trim: true, maxlength: 180 },
  prompt: { type: String, required: true, trim: true, maxlength: 12000 },
  intervalMinutes: { type: Number, required: true, min: 0.01, max: 525600000, default: 1440 },
  recurrenceUnit: { type: String, enum: ["seconds", "minutes", "hours", "days", "weeks", "months", "years"] },
  recurrenceInterval: { type: Number, min: 1, max: 3650 },
  scheduleTime: { type: String, match: /^(?:[01]\d|2[0-3]):[0-5]\d$/ },
  timezone: { type: String, default: "Africa/Lagos", maxlength: 80 },
  enabled: { type: Boolean, default: true, index: true },
  reportingEnabled: { type: Boolean, default: true, index: true },
  nextRunAt: { type: Date, required: true, index: true },
  lastRunAt: Date,
  lastTaskId: { type: Schema.Types.ObjectId, ref: "AITask" },
  lastError: { type: String, maxlength: 2000 },
}, { timestamps: true });

AIAutomationScheduleSchema.index({ enabled: 1, nextRunAt: 1 });
const AIAutomationSchedule: Model<IAIAutomationSchedule> =
  models.AIAutomationSchedule || model<IAIAutomationSchedule>("AIAutomationSchedule", AIAutomationScheduleSchema);
export default AIAutomationSchedule;
