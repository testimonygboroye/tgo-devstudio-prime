import { Schema, model, models, type Document, type Model } from "mongoose";

export type HostRoutingDirection = "disabled" | "vercel_to_render" | "render_to_vercel" | "vercel_to_netlify" | "netlify_to_vercel" | "render_to_netlify" | "netlify_to_render";
export interface IHostRoutingConfig extends Document {
  key: string;
  direction: HostRoutingDirection;
  updatedBy?: string;
  updatedAt: Date;
  createdAt: Date;
}
const HostRoutingConfigSchema = new Schema<IHostRoutingConfig>({
  key: { type: String, default: "global", unique: true, immutable: true },
  direction: { type: String, enum: ["disabled", "vercel_to_render", "render_to_vercel", "vercel_to_netlify", "netlify_to_vercel", "render_to_netlify", "netlify_to_render"], default: "disabled", required: true },
  updatedBy: { type: String, maxlength: 160 },
}, { timestamps: true });
const HostRoutingConfig: Model<IHostRoutingConfig> = models.HostRoutingConfig || model<IHostRoutingConfig>("HostRoutingConfig", HostRoutingConfigSchema);
export default HostRoutingConfig;
