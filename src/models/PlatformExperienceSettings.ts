import { Schema, model, models, type Document, type Model } from "mongoose";

export type ScrollPortal = "public" | "admin" | "client" | "workforce";
export type ScrollDurations = { topDurationMs: number; bottomDurationMs: number };
export type PortalScrollSettings = Record<ScrollPortal, ScrollDurations>;

export const DEFAULT_PORTAL_SCROLL_SETTINGS: PortalScrollSettings = {
  public: { topDurationMs: 900, bottomDurationMs: 900 },
  admin: { topDurationMs: 900, bottomDurationMs: 900 },
  client: { topDurationMs: 900, bottomDurationMs: 900 },
  workforce: { topDurationMs: 900, bottomDurationMs: 900 },
};

export interface IPlatformExperienceSettings extends Document {
  key: string;
  scrollNavigation: PortalScrollSettings;
  createdAt: Date;
  updatedAt: Date;
}

const durationSchema = new Schema(
  {
    topDurationMs: { type: Number, min: 150, max: 6000, default: 900 },
    bottomDurationMs: { type: Number, min: 150, max: 6000, default: 900 },
  },
  { _id: false },
);

const schema = new Schema<IPlatformExperienceSettings>(
  {
    key: { type: String, required: true, default: "global", unique: true },
    scrollNavigation: {
      public: { type: durationSchema, default: () => ({}) },
      admin: { type: durationSchema, default: () => ({}) },
      client: { type: durationSchema, default: () => ({}) },
      workforce: { type: durationSchema, default: () => ({}) },
    },
  },
  { timestamps: true },
);

const PlatformExperienceSettingsModel: Model<IPlatformExperienceSettings> =
  models.PlatformExperienceSettings ||
  model<IPlatformExperienceSettings>("PlatformExperienceSettings", schema);

export default PlatformExperienceSettingsModel;
