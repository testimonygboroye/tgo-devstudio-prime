import { Schema, model, models, type Model, type Document } from "mongoose";

export interface IAIAutomationControl extends Document {
  key: string;
  automationEnabled: boolean;
  reportingEnabled: boolean;
  schedulerEnabled: boolean;
}
const schema = new Schema<IAIAutomationControl>({
  key: { type: String, required: true, unique: true, default: "global" },
  automationEnabled: { type: Boolean, default: true },
  reportingEnabled: { type: Boolean, default: true },
  schedulerEnabled: { type: Boolean, default: true },
}, { timestamps: true });
const AIAutomationControl: Model<IAIAutomationControl> =
  models.AIAutomationControl || model<IAIAutomationControl>("AIAutomationControl", schema);
export default AIAutomationControl;
