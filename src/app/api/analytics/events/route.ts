import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { requireContentPermission, unauthorizedResponse, forbiddenResponse } from "@/lib/auth/authorize";
import AnalyticsEvent, { type AnalyticsEventName } from "@/models/AnalyticsEvent";
import type { AnalyticsSurface } from "@/models/AnalyticsPeriod";
import { countryName, parseUserAgent } from "@/lib/analytics/visitor";
import PageView from "@/models/PageView";
import Visitor from "@/models/Visitor";
import ContactSubmission from "@/models/ContactSubmission";
import NewsletterSubscriber from "@/models/NewsletterSubscriber";
import ConsultationBooking from "@/models/ConsultationBooking";
import { TRUSTED_ANALYTICS_TRAFFIC_FILTER, getDefaultAnalyticsRange, getUtcDayRange } from "@/lib/analytics/reporting";
import { getPublicTrafficAggregate } from "@/lib/analytics/aggregate";
import { ensureActiveAnalyticsPeriod, SURFACES } from "@/lib/analytics/periods";

export const dynamic = "force-dynamic";

const ALLOWED_EVENTS: AnalyticsEventName[] = [
  "contact_form_submitted", "newsletter_subscribed", "whatsapp_click", "email_click", "book_call_click", "calendly_event_scheduled",
  "contact_cta_click", "portfolio_click", "service_click", "newsletter_signup_click", "cta_click", "web_vital",
];
const ID_PATTERN = /^[a-zA-Z0-9-]{12,80}$/;

function safePath(value: unknown): string {
  if (typeof value !== "string") return "/";
  const path = value.split("?")[0].split("#")[0].slice(0, 500);
  return path.startsWith("/") ? path : "/";
}

function safeTarget(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  try {
    const url = new URL(value);
    return (url.origin + url.pathname).slice(0, 500);
  } catch {
    return value.startsWith("/") ? value.split("?")[0].slice(0, 500) : undefined;
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const eventName = body?.eventName as AnalyticsEventName;
    if (!ALLOWED_EVENTS.includes(eventName)) {
      return NextResponse.json({ status: "error", message: "Unsupported analytics event." }, { status: 400 });
    }

    const metricNames = ["LCP", "INP", "CLS", "FCP", "TTFB"];
    const metricName = typeof body?.metricName === "string" && metricNames.includes(body.metricName) ? body.metricName : undefined;
    const metricValue = typeof body?.metricValue === "number" && Number.isFinite(body.metricValue) ? body.metricValue : undefined;
    const metricRating = ["good", "needs-improvement", "poor"].includes(body?.metricRating) ? body.metricRating : undefined;
    if (eventName === "web_vital" && (!metricName || metricValue === undefined || metricValue < 0 || metricValue > 120000)) {
      return NextResponse.json({ status: "error", message: "A valid Core Web Vital metric is required." }, { status: 400 });
    }

    const userAgent = request.headers.get("user-agent") || "";
    const requestHost = (request.headers.get("x-forwarded-host") || request.headers.get("host") || "").split(",")[0].trim().toLowerCase().split(":")[0];
    const isVercelPreview = requestHost.endsWith(".vercel.app") && !["tgo-devstudio-prime.vercel.app", "tgo-devstudio-prime-testimonygboroye.vercel.app"].includes(requestHost);
    if (isVercelPreview || /HeadlessChrome|PhantomJS|Playwright|Puppeteer|bot|crawler|spider|slurp|facebookexternalhit|TelegramBot|Twitterbot|LinkedInBot|Discordbot|Google-InspectionTool/i.test(userAgent) || /bot|crawler|spider|slurp|facebookexternalhit|TelegramBot|Twitterbot|LinkedInBot|Discordbot|Google-InspectionTool/i.test(userAgent)) {
      return NextResponse.json({ status: "ok", ignored: true });
    }

    const session = await getAuthenticatedSession(request);
    const visitorId = request.cookies.get("tgo_visitor_id")?.value || (ID_PATTERN.test(body?.visitorId || "") ? body.visitorId : undefined);
    const sessionId = request.cookies.get("tgo_session_id")?.value || (ID_PATTERN.test(body?.sessionId || "") ? body.sessionId : undefined);
    const eventId = ID_PATTERN.test(body?.eventId || "") ? body.eventId : randomUUID();
    const requestedSurface = body?.surface === "client" || body?.surface === "admin" ? body.surface : "public";
    await connectToDatabase();

    if (session && session.user.accountType !== "client" && requestedSurface !== "admin") {
      if (visitorId) {
        await AnalyticsEvent.updateMany({ visitorId }, { $set: { isInternal: true } });
      }
      return NextResponse.json({ status: "ok", ignored: true });
    }

    if (!session && requestedSurface === "admin") return NextResponse.json({ status: "ok", ignored: true });
    if (session?.user.accountType === "client" && requestedSurface === "admin") return NextResponse.json({ status: "ok", ignored: true });
    const resolvedSurface = session && session.user.accountType !== "client" ? "admin" : requestedSurface;

    const knownVisitor = visitorId
      ? await Visitor.findOne({ visitorId }).select("isInternal").lean()
      : null;

    await AnalyticsEvent.updateOne(
      { eventId },
      {
        $setOnInsert: {
          eventId,
          eventName,
          surface: resolvedSurface,
          visitorId,
          sessionId,
          path: safePath(body?.path),
          target: safeTarget(body?.target),
          placement: typeof body?.placement === "string" ? body.placement.slice(0, 80) : undefined,
          itemType: typeof body?.itemType === "string" ? body.itemType.slice(0, 80) : undefined,
          itemSlug: typeof body?.itemSlug === "string" ? body.itemSlug.slice(0, 160) : undefined,
          metricName,
          metricValue,
          metricRating,
          deviceType: eventName === "web_vital" ? parseUserAgent(userAgent).deviceType : undefined,
          isInternal: resolvedSurface === "admin" ? false : Boolean(knownVisitor?.isInternal),
        },
      },
      { upsert: true, setDefaultsOnInsert: true }
    );

    return NextResponse.json({ status: "ok" });
  } catch (error) {
    console.error("[TGO Analytics] Event tracking failed:", error);
    return NextResponse.json({ status: "error", message: "Event tracking failed." }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  const session = await getAuthenticatedSession(request);
  if (!session) return unauthorizedResponse();
  if (!session.role.isFounderRole && !session.role.featurePermissions?.includes("founder.analytics.view") && !requireContentPermission(session, "contactSubmissions", "viewAnalytics")) {
    return forbiddenResponse("You do not have permission to view analytics.");
  }

  const rangeParam = request.nextUrl.searchParams.get("range") || "30d";
  const fromParam = request.nextUrl.searchParams.get("from");
  const toParam = request.nextUrl.searchParams.get("to");
  const now = new Date();
  const presetDurations: Record<string, number> = {
    "1h": 60 * 60 * 1000,
    "24h": 24 * 60 * 60 * 1000,
    "7d": 7 * 24 * 60 * 60 * 1000,
    "30d": 30 * 24 * 60 * 60 * 1000,
    "90d": 90 * 24 * 60 * 60 * 1000,
    "365d": 365 * 24 * 60 * 60 * 1000,
    "7": 7 * 24 * 60 * 60 * 1000,
    "30": 30 * 24 * 60 * 60 * 1000,
    "90": 90 * 24 * 60 * 60 * 1000,
    "365": 365 * 24 * 60 * 60 * 1000,
  };
  const isCustomRange = Boolean(fromParam || toParam);
  let start: Date;
  let end: Date;
  if (isCustomRange) {
    const dayRange = getUtcDayRange(fromParam, toParam, now);
    start = dayRange.$gte;
    end = dayRange.$lt;
    if (!fromParam || !toParam || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start >= end || start > now) {
      return NextResponse.json({ status: "error", message: "Choose a valid UTC calendar-date range that does not start in the future." }, { status: 400 });
    }
  } else {
    const duration = presetDurations[rangeParam] || presetDurations["30d"];
    const defaults = getDefaultAnalyticsRange(now);
    end = now;
    start = rangeParam === "30d" || rangeParam === "30" ? defaults.start : new Date(now.getTime() - duration);
  }
  const durationMs = end.getTime() - start.getTime();
  const range = isCustomRange ? "custom" : rangeParam;
  const surfaceParam = new URL(request.url).searchParams.get("surface") || "all";
  const allowedSurfaces = ["public", "client", "admin"];
  await connectToDatabase();
  const surfaceFilter = allowedSurfaces.includes(surfaceParam) ? { surface: surfaceParam } : { surface: { $in: allowedSurfaces } };
  const selectedSurfaces = allowedSurfaces.includes(surfaceParam) ? [surfaceParam] : SURFACES;
  const activePeriods = await Promise.all(selectedSurfaces.map((surface) => ensureActiveAnalyticsPeriod(surface as AnalyticsSurface)));
  const activePeriodMatch = { $or: activePeriods.map((period) => ({ surface: period.surface, createdAt: { $gte: period.startedAt } })) };
  const publicPeriodStart = activePeriods.find((period) => period.surface === "public")?.startedAt || new Date(0);
  const trustedTrafficFilter = { ...TRUSTED_ANALYTICS_TRAFFIC_FILTER, ...surfaceFilter, ...activePeriodMatch };
  const match = { ...trustedTrafficFilter, createdAt: { $gte: start, $lt: end } };
  const bucketFormat = durationMs <= 48 * 60 * 60 * 1000 ? "%Y-%m-%d %H:00" : "%Y-%m-%d";

  const trustedVisitorIds = await PageView.distinct("visitorId", trustedTrafficFilter as never);
  const eventMatch = {
    ...surfaceFilter,
    createdAt: { $gte: start, $lt: end },
    isInternal: { $ne: true },
    $and: [
      activePeriodMatch,
      { $or: [
        { visitorId: { $exists: false } },
        { visitorId: { $in: trustedVisitorIds } },
      ] },
    ],
  };
  const [sharedTraffic, eventGroups, webVitals, contactSubmissions, newsletterSubscriptions, completedBookings, portalConversionGroups] = await Promise.all([
    getPublicTrafficAggregate(match, { bucketFormat }),
    AnalyticsEvent.aggregate([{ $match: { ...eventMatch, eventName: { $ne: "web_vital" } } }, { $group: { _id: "$eventName", count: { $sum: 1 } } }, { $project: { _id: 0, eventName: "$_id", count: 1 } }, { $sort: { count: -1 } }]),
    AnalyticsEvent.aggregate([{ $match: { ...eventMatch, visitorId: { $in: trustedVisitorIds }, eventName: "web_vital", metricName: { $exists: true }, metricValue: { $exists: true } } }, { $group: { _id: { metricName: "$metricName", deviceType: "$deviceType" }, samples: { $sum: 1 }, average: { $avg: "$metricValue" }, worst: { $max: "$metricValue" } } }, { $project: { _id: 0, metricName: "$_id.metricName", deviceType: "$_id.deviceType", samples: 1, average: { $round: ["$average", 2] }, worst: { $round: ["$worst", 2] } } }, { $sort: { metricName: 1, deviceType: 1 } }]),
    surfaceParam === "all" || surfaceParam === "public" ? ContactSubmission.countDocuments({ createdAt: { $gte: start > publicPeriodStart ? start : publicPeriodStart, $lt: end } }) : Promise.resolve(0),
    surfaceParam === "all" || surfaceParam === "public" ? NewsletterSubscriber.countDocuments({
      status: "subscribed",
      $or: [{ createdAt: { $gte: start > publicPeriodStart ? start : publicPeriodStart, $lt: end } }, { updatedAt: { $gte: start > publicPeriodStart ? start : publicPeriodStart, $lt: end } }],
    }) : Promise.resolve(0),
    surfaceParam === "all" || surfaceParam === "public" ? ConsultationBooking.countDocuments({
      status: { $in: ["confirmed", "completed"] },
      createdAt: { $gte: start > publicPeriodStart ? start : publicPeriodStart, $lt: end },
    }) : Promise.resolve(0),
    AnalyticsEvent.aggregate([{ $match: { ...eventMatch, surface: { $in: ["client", "admin"] }, eventName: { $in: ["contact_form_submitted", "newsletter_subscribed", "calendly_event_scheduled"] } } }, { $group: { _id: "$surface", count: { $sum: 1 } } }]),
  ]);

  const publicConversions = contactSubmissions + newsletterSubscriptions + completedBookings;
  const portalConversions = portalConversionGroups.reduce((sum: number, row: { _id: string; count: number }) => sum + Number(row.count), 0);
  const conversions = publicConversions + portalConversions;
  return NextResponse.json({
    status: "ok",
    range,
    since: start.toISOString(),
    until: end.toISOString(),
    summary: {
      visitors: sharedTraffic.uniqueVisitors,
      pageViews: sharedTraffic.pageViews,
      sessions: sharedTraffic.sessions,
      pagesPerVisitor: sharedTraffic.uniqueVisitors ? Number((sharedTraffic.pageViews / sharedTraffic.uniqueVisitors).toFixed(2)) : 0,
      contactSubmissions,
      newsletterSubscriptions,
      completedBookings,
      conversions,
      conversionRate: sharedTraffic.uniqueVisitors ? Number(((conversions / sharedTraffic.uniqueVisitors) * 100).toFixed(2)) : 0,
    },
    events: eventGroups,
    webVitals,
    topPages: sharedTraffic.topPages,
    countries: sharedTraffic.countries.map((item) => ({ ...item, country: countryName(item.country) || item.country })),
    devices: sharedTraffic.devices,
    sources: sharedTraffic.sources,
    daily: sharedTraffic.dailyVisitors.map((item) => ({ date: item._id, visitors: item.visitors, views: item.views })),
  });
}
