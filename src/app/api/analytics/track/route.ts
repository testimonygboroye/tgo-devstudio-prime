import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db";
import PageView from "@/models/PageView";
import AnalyticsEvent from "@/models/AnalyticsEvent";
import Visitor, {
  type VisitorStatus,
} from "@/models/Visitor";
import {
  getClientMetadata,
  getDeploymentHost,
  getDeploymentProvider,
  getVisitorGeo,
  parseUserAgent,
  isLikelyGeoMismatch,
  isLikelySyntheticBrowserTraffic,
} from "@/lib/analytics/visitor";

const VISITOR_COOKIE = "tgo_visitor_id";
const SESSION_COOKIE = "tgo_session_id";

const SESSION_MAX_AGE = 60 * 30;
const VISITOR_MAX_AGE = 60 * 60 * 24 * 365;

function determineStatus(params: {
  isNewVisitor: boolean;
  totalPageViews: number;
  totalSessions: number;
  lastSeen?: Date;
  firstSeen?: Date;
}): VisitorStatus {
  if (params.isNewVisitor) {
    return "new";
  }

  const now = Date.now();

  const lastSeenAge = params.lastSeen
    ? now - new Date(params.lastSeen).getTime()
    : 0;

  const firstSeenAge = params.firstSeen
    ? now - new Date(params.firstSeen).getTime()
    : 0;

  const daysSinceLastSeen =
    lastSeenAge / (1000 * 60 * 60 * 24);

  const daysSinceFirstSeen =
    firstSeenAge / (1000 * 60 * 60 * 24);

  if (daysSinceLastSeen > 30) {
    return "dormant";
  }

  if (
    params.totalPageViews >= 20 ||
    params.totalSessions >= 10
  ) {
    return "highly-active";
  }

  if (
    daysSinceFirstSeen >= 14 &&
    params.totalSessions >= 5
  ) {
    return "constant";
  }

  if (
    daysSinceLastSeen <= 7 &&
    params.totalPageViews >= 5
  ) {
    return "active";
  }

  return "returning";
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const path =
      typeof body?.path === "string"
        ? body.path.slice(0, 2000)
        : "";

    if (!path) {
      return NextResponse.json(
        {
          status: "error",
          message: "path is required.",
        },
        { status: 400 }
      );
    }

    const visitorCookie = request.cookies.get(VISITOR_COOKIE)?.value;
    const sessionCookie = request.cookies.get(SESSION_COOKIE)?.value;
    const validId = (value: unknown): value is string => typeof value === "string" && /^[a-zA-Z0-9-]{12,80}$/.test(value);
    const visitorId = validId(visitorCookie) ? visitorCookie : (validId(body?.visitorId) ? body.visitorId : randomUUID());
    const sessionId = sessionCookie || (validId(body?.sessionId) ? body.sessionId : randomUUID());
    const eventId = validId(body?.eventId) ? body.eventId : randomUUID();

    const userAgent = request.headers.get("user-agent") || "unknown";
    const requestHost = (request.headers.get("x-forwarded-host") || request.headers.get("host") || "").split(",")[0].trim().toLowerCase().split(":")[0];
    const isVercelPreview = requestHost.endsWith(".vercel.app") && !["tgo-devstudio-prime.vercel.app", "tgo-devstudio-prime-testimonygboroye.vercel.app"].includes(requestHost);
    if (isVercelPreview || /HeadlessChrome|PhantomJS|Playwright|Puppeteer/i.test(userAgent) || /bot|crawler|spider|slurp|facebookexternalhit|TelegramBot|Twitterbot|LinkedInBot|Discordbot|Google-InspectionTool/i.test(userAgent)) {
      return NextResponse.json({ status: "ok", ignored: true });
    }
    const requestedSurface = body?.surface === "client" || body?.surface === "admin" ? body.surface : "public";
    const authenticatedSession = await getAuthenticatedSession(request);
    if (authenticatedSession && authenticatedSession.user.accountType !== "client" && requestedSurface !== "admin") {
      await connectToDatabase();
      await Visitor.updateOne({ visitorId }, { $set: { isInternal: true } });
      await PageView.updateMany({ visitorId }, { $set: { isInternal: true } });
      await AnalyticsEvent.updateMany({ visitorId }, { $set: { isInternal: true } });
      return NextResponse.json({ status: "ok", ignored: true });
    }

    if (!authenticatedSession && requestedSurface !== "public") return NextResponse.json({ status: "ok", ignored: true });
    if (authenticatedSession?.user.accountType === "client" && requestedSurface === "admin") return NextResponse.json({ status: "ok", ignored: true });

    const resolvedSurface = authenticatedSession && authenticatedSession.user.accountType !== "client" ? "admin" : requestedSurface;
    const parsedUserAgent =
      parseUserAgent(userAgent);

    const client =
      getClientMetadata(body?.metadata);

    const detectedGeo = getVisitorGeo(request);
    const geo = isLikelyGeoMismatch(client.timezone, detectedGeo.countryCode)
      ? { ...detectedGeo, region: undefined, city: undefined }
      : detectedGeo;

    const deploymentHost =
      getDeploymentHost(request);

    const deploymentProvider =
      getDeploymentProvider(deploymentHost);

    const requestUrl = new URL(request.url);

    const pageUrl =
      typeof body?.url === "string"
        ? body.url.slice(0, 4000)
        : requestUrl.toString();

    let pageQuery: URLSearchParams;

    try {
      pageQuery = new URL(pageUrl).searchParams;
    } catch {
      pageQuery = requestUrl.searchParams;
    }

    const utmSource =
      client.utmSource ||
      pageQuery.get("utm_source") ||
      undefined;

    const utmMedium =
      client.utmMedium ||
      pageQuery.get("utm_medium") ||
      undefined;

    const utmCampaign =
      client.utmCampaign ||
      pageQuery.get("utm_campaign") ||
      undefined;

    const utmTerm =
      client.utmTerm ||
      pageQuery.get("utm_term") ||
      undefined;

    const utmContent =
      client.utmContent ||
      pageQuery.get("utm_content") ||
      undefined;

    const referrer =
      client.referrer ||
      request.headers.get("referer") ||
      undefined;
    const isSuspectedAutomation = isLikelySyntheticBrowserTraffic({
      userAgent,
      deviceType: parsedUserAgent.deviceType,
      timezone: client.timezone || geo.timezone,
      referrer,
      host: deploymentHost,
      path,
    });

    const now = new Date();

    await connectToDatabase();

    const existingVisitor =
      await Visitor.findOne({ visitorId })
        .select(
          "firstSeen lastSeen totalPageViews totalSessions isInternal"
        )
        .lean();

    const previousPageViews = existingVisitor?.totalPageViews || 0;
    const previousSessions = existingVisitor?.totalSessions || 0;
    const existingSession = Boolean(await PageView.exists({ sessionId, visitorId }));
    let inserted = false;
    try {
      const result = await PageView.updateOne(
        { eventId },
        { $setOnInsert: {
          eventId, path, visitorId, sessionId, userAgent, referrer, surface: resolvedSurface, isInternal: resolvedSurface === "admin" ? false : Boolean(existingVisitor?.isInternal), isSuspectedAutomation,
          host: deploymentHost, deploymentProvider, language: client.language,
          deviceType: parsedUserAgent.deviceType, browser: parsedUserAgent.browser,
          operatingSystem: parsedUserAgent.operatingSystem, country: geo.country,
          countryCode: geo.countryCode, region: geo.region, city: geo.city,
          timezone: client.timezone || geo.timezone, utmSource, utmMedium,
          utmCampaign, utmTerm, utmContent,
        } },
        { upsert: true, setDefaultsOnInsert: true },
      );
      inserted = Number(result.upsertedCount || 0) > 0;
    } catch (error) {
      if (!(typeof error === "object" && error !== null && "code" in error && Number(error.code) === 11000)) throw error;
    }
    if (inserted) {
      const totalPageViews = previousPageViews + 1;
      const totalSessions = previousSessions + (existingSession ? 0 : 1);
      const status = determineStatus({
        isNewVisitor: !existingVisitor, totalPageViews, totalSessions,
        lastSeen: existingVisitor?.lastSeen, firstSeen: existingVisitor?.firstSeen,
      });
      await Visitor.findOneAndUpdate(
        { visitorId },
        {
          $setOnInsert: { visitorId, firstSeen: now, firstPath: path, firstReferrer: referrer, activeDays: 1 },
          $set: {
            lastSeen: now, lastActiveAt: now, latestPath: path, latestReferrer: referrer,
            language: client.language, languages: client.languages,
            timezone: client.timezone || geo.timezone, screenWidth: client.screenWidth,
            screenHeight: client.screenHeight, viewportWidth: client.viewportWidth,
            viewportHeight: client.viewportHeight, isStandalonePwa: client.isStandalonePwa,
            cookiesEnabled: client.cookiesEnabled, deviceType: parsedUserAgent.deviceType,
            deviceModel: parsedUserAgent.deviceModel, browser: parsedUserAgent.browser,
            browserVersion: parsedUserAgent.browserVersion, operatingSystem: parsedUserAgent.operatingSystem,
            operatingSystemVersion: parsedUserAgent.operatingSystemVersion,
            country: geo.country, countryCode: geo.countryCode, region: geo.region,
            city: geo.city, deploymentHost, deploymentProvider,
            utmSource, utmMedium, utmCampaign, utmTerm, utmContent, status,
          },
          $inc: { totalPageViews: 1, ...(!existingSession ? { totalSessions: 1 } : {}) },
        },
        { upsert: true, setDefaultsOnInsert: true },
      );
    }

    const response =
      NextResponse.json({
        status: "ok",
      });

    response.cookies.set(VISITOR_COOKIE, visitorId, {
      httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: VISITOR_MAX_AGE,
    });

    response.cookies.set(
      SESSION_COOKIE,
      sessionId,
      {
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        path: "/",
        maxAge: SESSION_MAX_AGE,
      }
    );

    return response;
  } catch (error) {
    console.error(
      "[TGO Analytics] Tracking failed:",
      error
    );

    return NextResponse.json(
      {
        status: "error",
        message:
          "Analytics tracking failed.",
      },
      { status: 500 }
    );
  }
}
