import { randomUUID } from "crypto";
import mongoose from "mongoose";
import AnalyticsPeriod, { type AnalyticsSurface } from "@/models/AnalyticsPeriod";
import PageView from "@/models/PageView";
import AnalyticsEvent from "@/models/AnalyticsEvent";
import ContactSubmission from "@/models/ContactSubmission";
import NewsletterSubscriber from "@/models/NewsletterSubscriber";
import ConsultationBooking from "@/models/ConsultationBooking";
import { TRUSTED_ANALYTICS_TRAFFIC_FILTER } from "@/lib/analytics/reporting";
import { getPublicTrafficAggregate } from "@/lib/analytics/aggregate";

export const SURFACES: AnalyticsSurface[] = ["public", "client", "admin"];

let migration: Promise<void> | null = null;
async function migrateLegacySurfaces() {
  if (!migration) {
    migration = Promise.all([
      PageView.updateMany({ surface: { $in: ["client_workforce", "client-workforce"] } } as never, { $set: { surface: "client" } }),
      AnalyticsEvent.updateMany({ surface: { $in: ["client_workforce", "client-workforce"] } } as never, { $set: { surface: "client" } }),
      AnalyticsPeriod.updateMany({ surface: { $in: ["client_workforce", "client-workforce"] } } as never, { $set: { surface: "client" } }),
      PageView.updateMany({ surface: { $in: ["admin_workforce", "admin-workforce", "workforce"] } } as never, { $set: { surface: "admin" } }),
      AnalyticsEvent.updateMany({ surface: { $in: ["admin_workforce", "admin-workforce", "workforce"] } } as never, { $set: { surface: "admin" } }),
      AnalyticsPeriod.updateMany({ surface: { $in: ["admin_workforce", "admin-workforce", "workforce"] } } as never, { $set: { surface: "admin" } }),
      PageView.updateMany({ surface: { $exists: false } } as never, { $set: { surface: "public" } }),
      AnalyticsEvent.updateMany({ surface: { $exists: false } } as never, { $set: { surface: "public" } }),
    ]).then(() => undefined).catch((error) => {
      migration = null;
      throw error;
    });
  }
  await migration;
}

export async function ensureActiveAnalyticsPeriod(surface: AnalyticsSurface) {
  await migrateLegacySurfaces();
  const activePeriods = await AnalyticsPeriod.find({ surface, status: "active" }).sort({ startedAt: 1 });
  let period = activePeriods[0] || null;
  if (activePeriods.length > 1) {
    await AnalyticsPeriod.deleteMany({ _id: { $in: activePeriods.slice(1).map((item) => item._id) } });
  }
  if (!period) {
    const [firstView, firstEvent, lastArchive] = await Promise.all([
      PageView.findOne({ surface }).sort({ createdAt: 1 }).select("createdAt").lean(),
      AnalyticsEvent.findOne({ surface }).sort({ createdAt: 1 }).select("createdAt").lean(),
      AnalyticsPeriod.findOne({ surface, status: "archived" }).sort({ endedAt: -1 }).select("endedAt archivedAt").lean(),
    ]);
    const first = [firstView?.createdAt, firstEvent?.createdAt].filter(Boolean).sort((a,b)=>new Date(a as Date).getTime()-new Date(b as Date).getTime())[0];
    const start = lastArchive?.endedAt || lastArchive?.archivedAt || first || new Date();
    period = await AnalyticsPeriod.create({ periodKey: randomUUID(), surface, startedAt: start, status: "active" });
  }
  return period;
}

export async function rolloverAnalytics(archivedBy: string, reason: "manual" | "scheduled" = "manual", operationKey?: string) {
  await migrateLegacySurfaces();
  if (operationKey) {
    const previous = await AnalyticsPeriod.find({ rolloverOperationKey: operationKey, status: "archived" }).sort({ surface: 1 }).lean();
    if (previous.length === SURFACES.length + 1) return { archivedAt: previous[0].archivedAt?.toISOString(), archives: previous.map((item) => ({ archiveId: String(item._id), surface: item.surface, archivedAt: item.archivedAt?.toISOString(), startedAt: item.startedAt.toISOString(), endedAt: item.endedAt?.toISOString() })) };
    if (previous.length) throw new Error("A partial analytics rollover was detected; automatic replay was stopped for safety.");
  }
  const archivedAt = new Date();
  const archives: Array<Record<string, unknown>> = [];
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      archives.length = 0;
      for (const surface of SURFACES) {
        const active = await ensureActiveAnalyticsPeriod(surface);
        const match = {
          ...TRUSTED_ANALYTICS_TRAFFIC_FILTER,
          surface,
          createdAt: { $gte: active.startedAt, $lt: archivedAt },
        };
        const traffic = await getPublicTrafficAggregate(match, { bucketFormat: "%Y-%m-%d" });
        const eventMatch = {
          surface,
          isInternal: { $ne: true },
          createdAt: { $gte: active.startedAt, $lt: archivedAt },
          $or: [
            { visitorId: { $exists: false } },
            { visitorId: { $in: traffic.visitorIds } },
          ],
        };
        const [eventBreakdown, conversionEvents, analyticsEvents, webVitals, campaigns, contactSubmissions, newsletterSubscriptions, completedBookings] = await Promise.all([
          AnalyticsEvent.aggregate([
            { $match: { ...eventMatch, eventName: { $ne: "web_vital" } } },
            { $group: { _id: "$eventName", count: { $sum: 1 } } },
            { $project: { _id: 0, eventName: "$_id", count: 1 } },
            { $sort: { count: -1 } },
          ]),
          AnalyticsEvent.aggregate([
            { $match: { ...eventMatch, eventName: { $in: ["contact_form_submitted", "newsletter_subscribed", "calendly_event_scheduled"] } } },
            { $group: { _id: "$eventName", count: { $sum: 1 }, visitors: { $addToSet: "$visitorId" } } },
            { $project: { _id: 0, eventName: "$_id", count: 1, uniqueVisitors: { $size: "$visitors" } } },
            { $sort: { count: -1 } },
          ]),
          AnalyticsEvent.countDocuments(eventMatch),
          AnalyticsEvent.aggregate([
            { $match: { ...eventMatch, eventName: "web_vital", metricName: { $exists: true }, metricValue: { $exists: true } } },
            { $group: { _id: { metricName: "$metricName", deviceType: "$deviceType" }, samples: { $sum: 1 }, average: { $avg: "$metricValue" }, worst: { $max: "$metricValue" } } },
            { $project: { _id: 0, metricName: "$_id.metricName", deviceType: "$_id.deviceType", samples: 1, average: { $round: ["$average", 2] }, worst: { $round: ["$worst", 2] } } },
            { $sort: { metricName: 1, deviceType: 1 } },
          ]),
          PageView.aggregate([
            { $match: { ...match, $or: [{ utmSource: { $exists: true, $ne: "" } }, { utmMedium: { $exists: true, $ne: "" } }, { utmCampaign: { $exists: true, $ne: "" } }] } },
            { $group: { _id: { source: "$utmSource", medium: "$utmMedium", campaign: "$utmCampaign" }, visitors: { $addToSet: "$visitorId" }, views: { $sum: 1 } } },
            { $project: { _id: 0, source: "$_id.source", medium: "$_id.medium", campaign: "$_id.campaign", visitors: { $size: "$visitors" }, views: 1 } },
            { $sort: { visitors: -1 } },
            { $limit: 50 },
          ]),
          surface === "public" ? ContactSubmission.countDocuments({ createdAt: { $gte: active.startedAt, $lt: archivedAt } }) : Promise.resolve(0),
          surface === "public" ? NewsletterSubscriber.countDocuments({ status: "subscribed", $or: [{ createdAt: { $gte: active.startedAt, $lt: archivedAt } }, { updatedAt: { $gte: active.startedAt, $lt: archivedAt } }] }) : Promise.resolve(0),
          surface === "public" ? ConsultationBooking.countDocuments({ status: { $in: ["confirmed", "completed"] }, createdAt: { $gte: active.startedAt, $lt: archivedAt } }) : Promise.resolve(0),
        ]);
        const trafficReport = {
          pageViews: traffic.pageViews,
          uniqueVisitors: traffic.uniqueVisitors,
          sessions: traffic.sessions,
          dailyVisitors: traffic.dailyVisitors,
          topPages: traffic.topPages,
          countries: traffic.countries,
          devices: traffic.devices,
          browsers: traffic.browsers,
          operatingSystems: traffic.operatingSystems,
          sources: traffic.sources,
        };
        const conversionBreakdown = conversionEvents.map((row: { eventName: string; count: number; uniqueVisitors: number }) => ({ ...row, conversionRate: trafficReport.uniqueVisitors ? Number(((Number(row.uniqueVisitors || 0) / trafficReport.uniqueVisitors) * 100).toFixed(2)) : 0 }));
        const eventConversionTotal = surface === "public" ? 0 : conversionEvents.reduce((sum: number, row: { count: number }) => sum + Number(row.count || 0), 0);
        const reporting = {
          ...trafficReport,
          eventBreakdown,
          conversionEvents,
          conversionBreakdown,
          conversionDenominator: trafficReport.uniqueVisitors,
          campaigns,
          analyticsEvents,
          webVitals,
          contactSubmissions,
          newsletterSubscriptions,
          completedBookings,
          conversions: contactSubmissions + newsletterSubscriptions + completedBookings + eventConversionTotal,
          conversionRate: trafficReport.uniqueVisitors ? Number((((contactSubmissions + newsletterSubscriptions + completedBookings + eventConversionTotal) / trafficReport.uniqueVisitors) * 100).toFixed(2)) : 0,
        };
        const archived = await AnalyticsPeriod.findOneAndUpdate(
          { _id: active._id, status: "active" },
          { $set: { endedAt: archivedAt, archivedAt, archivedBy, archiveReason: reason, rolloverOperationKey: operationKey, status: "archived", reporting } },
          { new: true, session },
        );
        if (!archived) throw new Error("Analytics period changed during rollover; retry safely.");
        const [next] = await AnalyticsPeriod.create([{
          periodKey: randomUUID(),
          surface,
          startedAt: archivedAt,
          status: "active",
        }], { session });
        archives.push({
          archiveId: String(archived._id),
          surface,
          archivedAt: archivedAt.toISOString(),
          startedAt: active.startedAt.toISOString(),
          endedAt: archivedAt.toISOString(),
          reporting,
          nextPeriodId: String(next._id),
        });
      }

    // Preserve a combined all-platform report as well as the three source reports.
    const windows = archives.map((archive) => ({
      surface: archive.surface as AnalyticsSurface,
      startedAt: new Date(String(archive.startedAt)),
    }));
    const overallMatch = {
      ...TRUSTED_ANALYTICS_TRAFFIC_FILTER,
      surface: { $in: SURFACES },
      $or: windows.map((window) => ({ surface: window.surface, createdAt: { $gte: window.startedAt, $lt: archivedAt } })),
    };
    const [overallTraffic, overallCampaigns, overallConversionEvents] = await Promise.all([
      getPublicTrafficAggregate(overallMatch, { bucketFormat: "%Y-%m-%d" }),
      PageView.aggregate([
        { $match: { ...overallMatch, $and: [{ $or: [{ utmSource: { $exists: true, $ne: "" } }, { utmMedium: { $exists: true, $ne: "" } }, { utmCampaign: { $exists: true, $ne: "" } }] }] } },
        { $group: { _id: { source: "$utmSource", medium: "$utmMedium", campaign: "$utmCampaign" }, visitors: { $addToSet: "$visitorId" }, views: { $sum: 1 } } },
        { $project: { _id: 0, source: "$_id.source", medium: "$_id.medium", campaign: "$_id.campaign", visitors: { $size: "$visitors" }, views: 1 } },
        { $sort: { visitors: -1 } },
        { $limit: 50 },
      ]),
      AnalyticsEvent.aggregate([
        { $match: { ...overallMatch, eventName: { $in: ["contact_form_submitted", "newsletter_subscribed", "calendly_event_scheduled"] } } },
        { $group: { _id: "$eventName", count: { $sum: 1 }, visitors: { $addToSet: "$visitorId" } } },
        { $project: { _id: 0, eventName: "$_id", count: 1, uniqueVisitors: { $size: "$visitors" } } },
        { $sort: { count: -1 } },
      ]),
    ]);
    const reports = archives.map((archive) => archive.reporting as Record<string, unknown>);
    const sumField = (field: string) => reports.reduce((total, report) => total + Number(report[field] || 0), 0);
    const mergeRows = (field: string, keyFields: string[], numericFields: string[]) => {
      const merged = new Map<string, Record<string, unknown>>();
      for (const report of reports) {
        const values = Array.isArray(report[field]) ? report[field] as Array<Record<string, unknown>> : [];
        for (const row of values) {
          const key = keyFields.map((key) => String(row[key] ?? "")).join("|");
          const current = merged.get(key) || Object.fromEntries(keyFields.map((name) => [name, row[name]]));
          for (const numeric of numericFields) current[numeric] = Number(current[numeric] || 0) + Number(row[numeric] || 0);
          merged.set(key, current);
        }
      }
      return [...merged.values()].sort((a, b) => Number(b[numericFields[0]] || 0) - Number(a[numericFields[0]] || 0));
    };
    const overallConversions = sumField("conversions");
    const overallConversionBreakdown = overallConversionEvents.map((row: { eventName: string; count: number; uniqueVisitors: number }) => ({ ...row, conversionRate: overallTraffic.uniqueVisitors ? Number(((Number(row.uniqueVisitors || 0) / overallTraffic.uniqueVisitors) * 100).toFixed(2)) : 0 }));
    const overallReporting = {
      pageViews: overallTraffic.pageViews,
      uniqueVisitors: overallTraffic.uniqueVisitors,
      sessions: overallTraffic.sessions,
      dailyVisitors: overallTraffic.dailyVisitors,
      topPages: overallTraffic.topPages,
      countries: overallTraffic.countries,
      devices: overallTraffic.devices,
      browsers: overallTraffic.browsers,
      operatingSystems: overallTraffic.operatingSystems,
      sources: overallTraffic.sources,
      campaigns: overallCampaigns,
      eventBreakdown: mergeRows("eventBreakdown", ["eventName"], ["count"]),
      conversionEvents: overallConversionBreakdown,
      conversionBreakdown: overallConversionBreakdown,
      conversionDenominator: overallTraffic.uniqueVisitors,
      analyticsEvents: sumField("analyticsEvents"),
      webVitals: (() => {
        const values = new Map<string, Record<string, unknown>>();
        for (const report of reports) for (const row of Array.isArray(report.webVitals) ? report.webVitals as Array<Record<string, unknown>> : []) {
          const key = String(row.metricName || "") + "|" + String(row.deviceType || "");
          const current = values.get(key) || { metricName: row.metricName, deviceType: row.deviceType, samples: 0, weightedTotal: 0, worst: 0 };
          const samples = Number(row.samples || 0);
          current.samples = Number(current.samples || 0) + samples;
          current.weightedTotal = Number(current.weightedTotal || 0) + Number(row.average || 0) * samples;
          current.worst = Math.max(Number(current.worst || 0), Number(row.worst || 0));
          values.set(key, current);
        }
        return [...values.values()].map((row) => {
          const samples = Number(row.samples || 0);
          const weightedTotal = Number(row.weightedTotal || 0);
          return { metricName: row.metricName, deviceType: row.deviceType, samples, average: samples ? Number((weightedTotal / samples).toFixed(2)) : 0, worst: Number(row.worst || 0) };
        });
      })(),
      contactSubmissions: sumField("contactSubmissions"),
      newsletterSubscriptions: sumField("newsletterSubscriptions"),
      completedBookings: sumField("completedBookings"),
      conversions: overallConversions,
      conversionRate: overallTraffic.uniqueVisitors ? Number(((overallConversions / overallTraffic.uniqueVisitors) * 100).toFixed(2)) : 0,
      includedSurfaces: SURFACES,
    };
    const overallStartedAt = windows.reduce((earliest, item) => item.startedAt < earliest ? item.startedAt : earliest, archivedAt);
    const [overallArchive] = await AnalyticsPeriod.create([{
      periodKey: randomUUID(),
      surface: "all",
      startedAt: overallStartedAt,
      endedAt: archivedAt,
      archivedAt,
      archivedBy,
      archiveReason: reason,
      rolloverOperationKey: operationKey,
      status: "archived",
      reporting: overallReporting,
    }], { session });
    archives.push({
      archiveId: String(overallArchive._id),
      surface: "all",
      archivedAt: archivedAt.toISOString(),
      startedAt: overallStartedAt.toISOString(),
      endedAt: archivedAt.toISOString(),
      reporting: overallReporting,
    });
    });
  } finally {
    await session.endSession();
  }
  return { archivedAt: archivedAt.toISOString(), archives: archives.map(({ archiveId, surface, startedAt, endedAt }) => ({ archiveId, surface, startedAt, endedAt, archivedAt: archivedAt.toISOString() })) };
}
