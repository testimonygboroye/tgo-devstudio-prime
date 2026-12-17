import { randomUUID } from "crypto";
import AnalyticsPeriod, { type AnalyticsSurface } from "@/models/AnalyticsPeriod";
import PageView from "@/models/PageView";
import AnalyticsEvent from "@/models/AnalyticsEvent";
import { TRUSTED_ANALYTICS_TRAFFIC_FILTER } from "@/lib/analytics/reporting";
import { getPublicTrafficAggregate } from "@/lib/analytics/aggregate";

const SURFACES: AnalyticsSurface[] = ["public", "client", "client_workforce"];
export async function ensureActiveAnalyticsPeriod(surface: AnalyticsSurface) {
  if (surface === "public") {
    await Promise.all([
      PageView.updateMany({ surface: { $exists: false } }, { $set: { surface: "public" } }),
      AnalyticsEvent.updateMany({ surface: { $exists: false } }, { $set: { surface: "public" } }),
    ]);
  }
  let period = await AnalyticsPeriod.findOne({ surface, status: "active" }).sort({ startedAt: -1 });
  if (!period) {
    const [firstView, firstEvent] = await Promise.all([
      PageView.findOne({ surface }).sort({ createdAt: 1 }).select("createdAt").lean(),
      AnalyticsEvent.findOne({ surface }).sort({ createdAt: 1 }).select("createdAt").lean(),
    ]);
    const first = [firstView?.createdAt, firstEvent?.createdAt].filter(Boolean).sort((a,b)=>new Date(a as Date).getTime()-new Date(b as Date).getTime())[0];
    period = await AnalyticsPeriod.create({ periodKey: randomUUID(), surface, startedAt: first || new Date(0), status: "active" });
  }
  return period;
}
export async function rolloverAnalytics(archivedBy: string, reason: "manual" | "scheduled" = "manual") {
  const archivedAt = new Date();
  const archives = [];
  for (const surface of SURFACES) {
    const active = await ensureActiveAnalyticsPeriod(surface);
    const match = { ...TRUSTED_ANALYTICS_TRAFFIC_FILTER, surface, createdAt: { $gte: active.startedAt, $lt: archivedAt } };
    const eventMatch = { surface, isInternal: { $ne: true }, createdAt: { $gte: active.startedAt, $lt: archivedAt } };
    const [pageViews, uniqueVisitors, conversions, events] = await Promise.all([
      PageView.countDocuments(match),
      PageView.distinct("visitorId", match),
      AnalyticsEvent.aggregate([{ $match: eventMatch }, { $group: { _id: "$eventName", count: { $sum: 1 } } }]),
      AnalyticsEvent.countDocuments(eventMatch),
    ]);
    const archive = await AnalyticsPeriod.findOneAndUpdate(
      { _id: active._id, status: "active" },
      { $set: { endedAt: archivedAt, archivedAt, archivedBy, archiveReason: reason, status: "archived", reporting: { ...traffic, visitorIds: undefined, conversionEvents: conversions, analyticsEvents: events } } },
      { new: true },
    );
    if (!archive) throw new Error("Analytics period changed during rollover; retry safely.");
    const next = await AnalyticsPeriod.create({ periodKey: randomUUID(), surface, startedAt: archivedAt, status: "active" });
    archives.push({ archiveId: String(archive._id), surface, archivedAt: archivedAt.toISOString(), startedAt: active.startedAt.toISOString(), endedAt: archivedAt.toISOString(), reporting: archive.reporting, nextPeriodId: String(next._id) });
  }
  return { archivedAt: archivedAt.toISOString(), archives };
}
export { SURFACES };
