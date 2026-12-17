import PageView from "@/models/PageView";
import type { FilterQuery } from "mongoose";

export interface PublicTrafficMatch {
  [key: string]: unknown;
}

export interface PublicTrafficAggregate {
  pageViews: number;
  visitorIds: string[];
  uniqueVisitors: number;
  sessions: number;
  dailyVisitors: Array<{ _id: string; visitors: number; views: number }>;
  topPages: Array<{ path: string; views: number; visitors: number }>;
  countries: Array<{ country: string; visitors: number; views: number }>;
  devices: Array<{ device: string; visitors: number; views: number }>;
  browsers: Array<{ browser: string; visitors: number; views: number }>;
  operatingSystems: Array<{ operatingSystem: string; visitors: number; views: number }>;
  sources: Array<{ source: string; visitors: number; views: number }>;
}

/**
 * The single source of truth for public traffic totals and breakdowns.
 * Both founder analytics screens pass their trusted page-view match here,
 * so their unfiltered metrics use identical records, UTC buckets and session rules.
 */
export async function getPublicTrafficAggregate(
  match: PublicTrafficMatch,
  options: { includeBreakdowns?: boolean; bucketFormat?: string } = {},
): Promise<PublicTrafficAggregate> {
  const includeBreakdowns = options.includeBreakdowns !== false;
  const filter = match as FilterQuery<Record<string, unknown>>;
  const [pageViews, visitorIds, sessionRows, dailyVisitors] = await Promise.all([
    PageView.countDocuments(filter),
    PageView.distinct("visitorId", filter),
    PageView.aggregate([
      { $match: { ...filter, sessionId: { $exists: true, $nin: [null, ""] } } },
      { $group: { _id: { visitorId: "$visitorId", sessionId: "$sessionId" } } },
      { $count: "count" },
    ]),
    PageView.aggregate([
      { $match: filter },
      { $project: { visitorId: 1, day: { $dateToString: { format: options.bucketFormat || "%Y-%m-%d", date: "$createdAt", timezone: "UTC" } } } },
      { $group: { _id: { day: "$day", visitorId: "$visitorId" }, views: { $sum: 1 } } },
      { $group: { _id: "$_id.day", visitors: { $sum: 1 }, views: { $sum: "$views" } } },
      { $sort: { _id: 1 } },
    ]),
  ]);

  const base: PublicTrafficAggregate = {
    pageViews,
    visitorIds: visitorIds as string[],
    uniqueVisitors: visitorIds.length,
    sessions: sessionRows[0]?.count || 0,
    dailyVisitors,
    topPages: [],
    countries: [],
    devices: [],
    browsers: [],
    operatingSystems: [],
    sources: [],
  };

  if (!includeBreakdowns) return base;

  const [topPages, countries, devices, browsers, operatingSystems, sources] = await Promise.all([
    PageView.aggregate([
      { $match: filter },
      { $group: { _id: "$path", views: { $sum: 1 }, visitors: { $addToSet: "$visitorId" } } },
      { $project: { _id: 0, path: "$_id", views: 1, visitors: { $size: "$visitors" } } },
      { $sort: { views: -1 } },
      { $limit: 10 },
    ]),
    PageView.aggregate([
      { $match: filter },
      {
        $group: {
          _id: {
            $cond: [
              { $ne: [{ $ifNull: ["$countryCode", ""] }, ""] },
              "$countryCode",
              { $cond: [{ $ne: [{ $ifNull: ["$country", ""] }, ""] }, "$country", "Unknown / not provided"] },
            ],
          },
          visitors: { $addToSet: "$visitorId" },
          views: { $sum: 1 },
        },
      },
      { $project: { _id: 0, country: "$_id", visitors: { $size: "$visitors" }, views: 1 } },
      { $sort: { visitors: -1 } },
      { $limit: 20 },
    ]),
    PageView.aggregate([
      { $match: { ...filter, deviceType: { $exists: true, $ne: "" } } },
      { $group: { _id: "$deviceType", visitors: { $addToSet: "$visitorId" }, views: { $sum: 1 } } },
      { $project: { _id: 0, device: "$_id", visitors: { $size: "$visitors" }, views: 1 } },
      { $sort: { visitors: -1 } },
    ]),
    PageView.aggregate([
      { $match: { ...filter, browser: { $exists: true, $ne: "" } } },
      { $group: { _id: "$browser", visitors: { $addToSet: "$visitorId" }, views: { $sum: 1 } } },
      { $project: { _id: 0, browser: "$_id", visitors: { $size: "$visitors" }, views: 1 } },
      { $sort: { visitors: -1 } },
    ]),
    PageView.aggregate([
      { $match: { ...filter, operatingSystem: { $exists: true, $ne: "" } } },
      { $group: { _id: "$operatingSystem", visitors: { $addToSet: "$visitorId" }, views: { $sum: 1 } } },
      { $project: { _id: 0, operatingSystem: "$_id", visitors: { $size: "$visitors" }, views: 1 } },
      { $sort: { visitors: -1 } },
    ]),
    PageView.aggregate([
      { $match: { ...filter, referrer: { $exists: true, $ne: "" } } },
      { $project: { host: { $arrayElemAt: [{ $split: ["$referrer", "/"] }, 2] }, visitorId: 1 } },
      { $match: { host: { $not: /(^|\.)tgo-devstudio-prime\.(vercel\.app|onrender\.com)$/i } } },
      { $group: { _id: "$host", visitors: { $addToSet: "$visitorId" }, views: { $sum: 1 } } },
      { $project: { _id: 0, source: "$_id", visitors: { $size: "$visitors" }, views: 1 } },
      { $sort: { visitors: -1 } },
      { $limit: 10 },
    ]),
  ]);

  return { ...base, topPages, countries, devices, browsers, operatingSystems, sources };
}
