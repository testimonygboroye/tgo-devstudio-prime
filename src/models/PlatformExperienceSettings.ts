import { Schema, model, models, type Document, type Model } from "mongoose";

export type ScrollPortal = "public" | "admin" | "client" | "workforce";
export type ScrollDurations = { topDurationMs: number; bottomDurationMs: number };
export type PortalScrollSettings = Record<ScrollPortal, ScrollDurations>;

export const DEFAULT_PORTAL_SCROLL_SETTINGS: PortalScrollSettings = {
  public: { topDurationMs: 700, bottomDurationMs: 700 },
  admin: { topDurationMs: 700, bottomDurationMs: 700 },
  client: { topDurationMs: 700, bottomDurationMs: 700 },
  workforce: { topDurationMs: 700, bottomDurationMs: 700 },
};

export interface IPlatformExperienceSettings extends Document {
  key: string;
  scrollNavigation: PortalScrollSettings;
  createdAt: Date;
  updatedAt: Date;
}

const durationSchema = new Schema(
  {
    topDurationMs: { type: Number, min: 150, max: 5000, default: 700 },
    bottomDurationMs: { type: Number, min: 150, max: 5000, default: 700 },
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
