import { Schema, model, models, type Model, type Document } from "mongoose";

export interface IPrelaunchControl extends Document {
  enabled: boolean;
  deviceAccessVersion: number;
  redirectSeconds: number;
  accessKeyHash?: string;
  content: Record<string, unknown>;
  updatedAt: Date;
}

const S = new Schema<IPrelaunchControl>({
  enabled: { type: Boolean, default: true },
  deviceAccessVersion: { type: Number, default: 1 },
  redirectSeconds: { type: Number, default: 25, min: 5, max: 180 },
  accessKeyHash: { type: String, select: false },
  content: { type: Schema.Types.Mixed, default: () => ({}) },
}, { timestamps: true });

const M: Model<IPrelaunchControl> = models.PrelaunchControl || model<IPrelaunchControl>("PrelaunchControl", S);
export default M;
