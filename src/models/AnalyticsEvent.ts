import { Schema, model, models, type Document, type Model } from "mongoose";

export type AnalyticsEventName =
  | "contact_form_submitted"
  | "newsletter_subscribed"
  | "whatsapp_click"
  | "email_click"
  | "book_call_click"
  | "calendly_event_scheduled"
  | "contact_cta_click"
  | "portfolio_click"
  | "service_click"
  | "newsletter_signup_click"
  | "cta_click"
  | "web_vital";

export interface IAnalyticsEvent extends Document {
  eventId: string;
  eventName: AnalyticsEventName;
  visitorId?: string;
  sessionId?: string;
  path: string;
  analyticsSurface?: "public" | "client" | "workforce" | "admin";
  target?: string;
  placement?: string;
  itemType?: string;
  itemSlug?: string;
  metricName?: string;
  metricValue?: number;
  metricRating?: string;
  deviceType?: string;
  isInternal: boolean;
  createdAt: Date;
}

const AnalyticsEventSchema = new Schema<IAnalyticsEvent>(
  {
    eventId: { type: String, required: true, unique: true, index: true },
    eventName: { type: String, required: true, index: true },
    visitorId: { type: String, index: true },
    sessionId: { type: String, index: true },
    path: { type: String, required: true, index: true },
    analyticsSurface: { type: String, enum: ["public", "client", "workforce", "admin"], default: "public", index: true },
    target: { type: String, maxlength: 500 },
    placement: { type: String, maxlength: 80 },
    itemType: { type: String, maxlength: 80 },
    itemSlug: { type: String, maxlength: 160 },
    metricName: { type: String, maxlength: 12, index: true },
    metricValue: { type: Number, min: 0 },
    metricRating: { type: String, maxlength: 24 },
    deviceType: { type: String, maxlength: 32, index: true },
    isInternal: { type: Boolean, default: false, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

AnalyticsEventSchema.index({ createdAt: -1, isInternal: 1, analyticsSurface: 1 });
AnalyticsEventSchema.index({ analyticsSurface: 1, createdAt: -1, isInternal: 1 });
AnalyticsEventSchema.index({ eventName: 1, createdAt: -1, isInternal: 1 });

const AnalyticsEvent: Model<IAnalyticsEvent> =
  models.AnalyticsEvent || model<IAnalyticsEvent>("AnalyticsEvent", AnalyticsEventSchema);

export default AnalyticsEvent;
