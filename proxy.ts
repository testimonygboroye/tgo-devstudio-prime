import { NextRequest, NextResponse } from "next/server";
import { createAdminRewriteMarker, getInternalAdminRewriteTarget, verifyAdminRewriteMarker } from "@/lib/security/adminRewrite";
import { verifyRequestOrigin, csrfRejectionResponse } from "@/lib/security/csrf";
import { verifyAccessToken } from "@/lib/auth/jwt";
import { logAuditAction } from "@/lib/audit/logAction";
import jwt from "jsonwebtoken";
import { connectToDatabase } from "@/lib/db";
import PrelaunchControl from "@/models/PrelaunchControl";
import WebsiteAccessControl from "@/models/WebsiteAccessControl";
import HostRoutingConfig from "@/models/HostRoutingConfig";

const INTERNAL_ADMIN_SEGMENT = "admin";
const STATE_CHANGING_METHODS = ["POST", "PUT", "PATCH", "DELETE"];
const adminPath = (process.env.ADMIN_PATH || "command-deck").trim();
const normalizedAdminPath = adminPath.startsWith("/") ? adminPath : `/${adminPath}`;

// Public submissions are intentionally excluded from admin mutation auditing.
const PUBLIC_SUBMISSION_PATTERNS = [
  /^\/api\/contact$/,
  /^\/api\/reviews$/,
  /^\/api\/newsletter$/,
  /^\/api\/careers\/[^/]+\/applications$/,
  /^\/api\/auth\/signup-via-invite$/,
  /^\/api\/auth\/forgot-password$/,
  /^\/api\/auth\/reset-password$/,
  /^\/api\/analytics\/track$/,
  /^\/api\/analytics\/events$/,
  /^\/api\/privacy\/deletion-requests$/,
  /^\/api\/(public|client|admin)\/ai-chat$/,
];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // Central access enforcement also covers APIs; a locked HTML shell must never
  // leave authenticated or public mutation endpoints callable behind it.
  if (pathname.startsWith("/api/")) {
    const accessExchange = pathname === "/api/prelaunch-device-access";
    // A valid signed-in session is allowed to continue using its own protected
    // portal APIs while the public website is locked. Each API route still performs
    // its own role, ownership and permission checks.
    let authenticatedApiRequest = false;
    const accessToken = request.cookies.get("accessToken")?.value;
    if (accessToken) {
      try { authenticatedApiRequest = Boolean(verifyAccessToken(accessToken).userId); }
      catch { authenticatedApiRequest = false; }
    }
    // Cron routes and sign-in routes validate their own shared secret/session.
    // Keep them reachable so a site lock cannot disable its own scheduler or admin login.
    const googleOAuthCallback = pathname === "/api/platform/integrations/google/callback";
    const googleOAuthStart = pathname === "/api/platform/integrations/google/authorize";
    const bypassSiteGate = accessExchange || googleOAuthCallback || googleOAuthStart || authenticatedApiRequest ||
      pathname === "/api/founder/operations/confirm" ||
      pathname.startsWith("/api/cron/") || pathname.startsWith("/api/auth/");
    if (!bypassSiteGate) {
      try {
        await connectToDatabase();
        const state = await WebsiteAccessControl.findOne({ key: "global" }).select("mode").lean();
        const locked = state?.mode === "locked" || (state?.mode !== "unlocked" && process.env.PRELAUNCH_GATE_ENABLED !== "false");
        if (locked) {
          const token = request.cookies.get("tgo_founder_device_access")?.value;
          let valid = false;
          if (token && process.env.JWT_ACCESS_SECRET) {
            try {
              const grant = jwt.verify(token, process.env.JWT_ACCESS_SECRET, { algorithms: ["HS256"], issuer: "tgo-devstudio", audience: "tgo-devstudio-site" }) as jwt.JwtPayload;
              const control = await PrelaunchControl.findOne().select("enabled deviceAccessVersion").lean();
              valid = grant.scope === "founder-device" && Number.isInteger(grant.version) && control?.enabled !== false && Number(control?.deviceAccessVersion ?? 1) === grant.version;
            } catch { valid = false; }
          }
          if (!valid) return NextResponse.json({ error: "Website access is locked. Authorize this device to continue." }, { status: 423, headers: { "Cache-Control": "no-store, max-age=0", "X-Robots-Tag": "noindex, nofollow" } });
        }
      } catch {
        return NextResponse.json({ error: "Website access state could not be verified. Protected API access is temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
      }
    }
    if (STATE_CHANGING_METHODS.includes(request.method) && !verifyRequestOrigin(request)) {
      return csrfRejectionResponse();
    }

    if (
      STATE_CHANGING_METHODS.includes(request.method) &&
      !PUBLIC_SUBMISSION_PATTERNS.some((pattern) => pattern.test(pathname))
    ) {
      const accessToken = request.cookies.get("accessToken")?.value;
      if (accessToken) {
        try {
          const payload = verifyAccessToken(accessToken);
          logAuditAction({ actorId: payload.userId, method: request.method, path: pathname }).catch(() => {});
        } catch {
          // Invalid or expired tokens do not create audit records.
        }
      }
    }
    return NextResponse.next();
  }

  // Optional one-way routing across all three production hosts. Exactly one
  // source-to-destination direction can be active, preventing redirect loops.
  const hostname = request.nextUrl.hostname.toLowerCase();
  const productionHosts = {
    vercel: "tgo-devstudio-prime.vercel.app",
    render: "tgo-devstudio-prime.onrender.com",
    netlify: "tgodevstudioprime.netlify.app",
  } as const;
  const hostKey = (Object.keys(productionHosts) as Array<keyof typeof productionHosts>)
    .find((key) => productionHosts[key] === hostname);
  if (hostKey) {
    try {
      await connectToDatabase();
      const routing = await HostRoutingConfig.findOne({ key: "global" }).select("direction").lean();
      const destinations: Record<string, keyof typeof productionHosts> = {
        vercel_to_render: "render", render_to_vercel: "vercel",
        vercel_to_netlify: "netlify", netlify_to_vercel: "vercel",
        render_to_netlify: "netlify", netlify_to_render: "render",
      };
      const [source] = String(routing?.direction || "").split("_to_");
      const destination = destinations[String(routing?.direction || "")];
      if (destination && source === hostKey && destination !== hostKey) {
        const target = `https://${productionHosts[destination]}`;
        return NextResponse.redirect(new URL(pathname + request.nextUrl.search, target), 307);
      }
    } catch {
      // Fail open: if shared routing config is unavailable, both hosts keep serving pages.
    }
  }

  let accessMode: "legacy" | "locked" | "unlocked" = "legacy";
  try {
    await connectToDatabase();
    const access = await WebsiteAccessControl.findOne({ key: "global" }).select("mode").lean();
    if (access?.mode === "locked" || access?.mode === "unlocked") accessMode = access.mode;
  } catch {
    accessMode = "locked";
  }

  // The prelaunch page and access exchange must remain reachable without a device grant.
  const publicGatePaths = ["/prelaunch", "/page-locked", "/preview-access"];
  const isPublicGatePath = publicGatePaths.some((path) => pathname === path || pathname.startsWith(path + "/"));
  const isStaticAsset =
    pathname.startsWith("/_next/") ||
    /\.(?:avif|css|gif|ico|jpe?g|js|json|map|png|svg|txt|webmanifest|webp|woff2?|ttf|xml)$/i.test(pathname) ||
    ["/opengraph-image", "/twitter-image", "/apple-icon", "/icon", "/favicon.ico", "/manifest.json", "/offline.html", "/robots.txt", "/sitemap.xml"].includes(pathname);

  if (accessMode === "unlocked" && isPublicGatePath) {
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });
  }

  const gateEnabled = accessMode === "locked" || (accessMode === "legacy" && process.env.PRELAUNCH_GATE_ENABLED !== "false");
  const isOperationConfirmationPage = pathname === "/founder-confirmation" || pathname.startsWith("/founder-confirmation/");
  const isAdminPage =
    pathname === normalizedAdminPath || pathname.startsWith(normalizedAdminPath + "/") ||
    pathname === "/admin" || pathname.startsWith("/admin/");
  if (!isPublicGatePath && !isStaticAsset && !isAdminPage && !isOperationConfirmationPage && gateEnabled) {
    const token = request.cookies.get("tgo_founder_device_access")?.value;
    let validDevice = false;

    if (token && process.env.JWT_ACCESS_SECRET) {
      try {
        const grant = jwt.verify(token, process.env.JWT_ACCESS_SECRET, {
          algorithms: ["HS256"],
          issuer: "tgo-devstudio",
          audience: "tgo-devstudio-site",
        }) as jwt.JwtPayload;

        if (grant.scope === "founder-device" && Number.isInteger(grant.version)) {
          await connectToDatabase();
          const control = await PrelaunchControl.findOne().select("enabled deviceAccessVersion").lean();
          validDevice = control?.enabled !== false && Number(control?.deviceAccessVersion ?? 1) === grant.version;
        }
      } catch {
        validDevice = false;
      }
    }

    if (!validDevice) {
      const url = request.nextUrl.clone();
      url.pathname = "/page-locked";
      url.search = "";
      url.searchParams.set("next", pathname + request.nextUrl.search);
      const response = NextResponse.redirect(url);
      response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
      response.headers.set("X-Robots-Tag", "noindex, nofollow");
      if (token) response.cookies.delete("tgo_founder_device_access");
      return response;
    }
  }

  if (
    normalizedAdminPath === "/" ||
    normalizedAdminPath.includes("..") ||
    normalizedAdminPath.includes("?") ||
    normalizedAdminPath.includes("#")
  ) {
    throw new Error("ADMIN_PATH must be a private path segment.");
  }

  const internalRewriteSource = request.headers.get("x-tgo-internal-admin-source") || "";
  const expectedInternalTarget = getInternalAdminRewriteTarget(internalRewriteSource, normalizedAdminPath);
  const isInternalAdminRewrite = Boolean(
    expectedInternalTarget === pathname &&
    verifyAdminRewriteMarker(
      request.headers.get("x-tgo-internal-admin-rewrite"),
      internalRewriteSource,
      pathname,
      process.env.JWT_ACCESS_SECRET,
    ),
  );

  // Keep the internal /admin route hidden while rewriting the configured private entry.
  if (!isInternalAdminRewrite && (pathname === `/${INTERNAL_ADMIN_SEGMENT}` || pathname.startsWith(`/${INTERNAL_ADMIN_SEGMENT}/`))) {
    return new NextResponse(null, { status: 404 });
  }

  const normalizedPathname = pathname.endsWith("/") ? (pathname.slice(0, -1) || "/") : pathname;

  // Serve the two concrete entry routes directly. Their filesystem pages are
  // deliberately explicit so the admin root and sign-in remain available even
  // on hosts where the internal rewrite is not applied consistently.
  if (
    normalizedPathname === normalizedAdminPath ||
    normalizedPathname === `${normalizedAdminPath}/login`
  ) {
    const response = NextResponse.next();
    response.headers.set("x-current-path", pathname + request.nextUrl.search);
    return response;
  }

  if (normalizedPathname === normalizedAdminPath || normalizedPathname.startsWith(`${normalizedAdminPath}/`)) {
    const remainder = normalizedPathname.slice(normalizedAdminPath.length);
    const url = request.nextUrl.clone();
    // The internal admin root has no index page; land at the real dashboard route.
    url.pathname = remainder && remainder !== "/" ? `/${INTERNAL_ADMIN_SEGMENT}${remainder}` : `/${INTERNAL_ADMIN_SEGMENT}/dashboard`;
    const rewriteHeaders = new Headers(request.headers);
    const rewriteMarker = createAdminRewriteMarker(normalizedPathname, url.pathname, process.env.JWT_ACCESS_SECRET);
    rewriteHeaders.set("x-tgo-internal-admin-source", normalizedPathname);
    if (rewriteMarker) rewriteHeaders.set("x-tgo-internal-admin-rewrite", rewriteMarker);
    else rewriteHeaders.delete("x-tgo-internal-admin-rewrite");
    const response = NextResponse.rewrite(url, { request: { headers: rewriteHeaders } });
    response.headers.set("x-current-path", pathname + request.nextUrl.search);
    return response;
  }

  const response = NextResponse.next();
  response.headers.set("x-current-path", pathname + request.nextUrl.search);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
