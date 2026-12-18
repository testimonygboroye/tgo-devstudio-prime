import { NextRequest, NextResponse } from "next/server";
import { verifyRequestOrigin, csrfRejectionResponse } from "@/lib/security/csrf";
import { verifyAccessToken } from "@/lib/auth/jwt";
import { logAuditAction } from "@/lib/audit/logAction";
import jwt from "jsonwebtoken";
import { connectToDatabase } from "@/lib/db";
import PrelaunchControl from "@/models/PrelaunchControl";
import WebsiteAccessControl from "@/models/WebsiteAccessControl";

const INTERNAL_ADMIN_SEGMENT = "admin";
const STATE_CHANGING_METHODS = ["POST", "PUT", "PATCH", "DELETE"];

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
  if (pathname.startsWith("/api/")) {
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

  // Optional one-way production host routing. Disabled until the founder explicitly enables it.
  const hostname = request.nextUrl.hostname.toLowerCase();
  const isVercelProduction = hostname === "tgo-devstudio-prime.vercel.app";
  const isRenderProduction = hostname === "tgo-devstudio-prime.onrender.com";
  if (isVercelProduction || isRenderProduction) {
    try {
      const routingResponse = await fetch("https://tgo-devstudio-prime.onrender.com/api/platform/host-routing", {
        cache: "no-store",
        headers: { accept: "application/json", "x-tgo-routing-check": "1" },
        signal: AbortSignal.timeout(4000),
      });
      if (routingResponse.ok) {
        const routing = await routingResponse.json() as { direction?: string };
        const shouldRedirect = (isVercelProduction && routing.direction === "vercel_to_render")
          || (isRenderProduction && routing.direction === "render_to_vercel");
        if (shouldRedirect) {
          const target = isVercelProduction ? "https://tgo-devstudio-prime.onrender.com" : "https://tgo-devstudio-prime.vercel.app";
          return NextResponse.redirect(new URL(pathname + request.nextUrl.search, target), 307);
        }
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
    // Preserve the existing environment-controlled gate if the access state cannot be read.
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
  if (!isPublicGatePath && !isStaticAsset && gateEnabled) {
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
      response.headers.set("X-Robots-Tag", "noindex, nofollow");
      if (token) response.cookies.delete("tgo_founder_device_access");
      return response;
    }
  }

  const adminPath = (process.env.ADMIN_PATH || "command-deck").trim();
  const normalizedAdminPath = adminPath.startsWith("/") ? adminPath : `/${adminPath}`;
  if (
    normalizedAdminPath === "/" ||
    normalizedAdminPath.includes("..") ||
    normalizedAdminPath.includes("?") ||
    normalizedAdminPath.includes("#")
  ) {
    throw new Error("ADMIN_PATH must be a private path segment.");
  }

  // Keep the internal /admin route hidden while rewriting the configured private entry.
  if (pathname === `/${INTERNAL_ADMIN_SEGMENT}` || pathname.startsWith(`/${INTERNAL_ADMIN_SEGMENT}/`)) {
    return new NextResponse(null, { status: 404 });
  }

  const normalizedPathname = pathname.endsWith("/") ? (pathname.slice(0, -1) || "/") : pathname;
  if (normalizedPathname === normalizedAdminPath || normalizedPathname.startsWith(`${normalizedAdminPath}/`)) {
    const remainder = normalizedPathname.slice(normalizedAdminPath.length);
    const url = request.nextUrl.clone();
    // The internal admin root has no index page; land at the real dashboard route.
    url.pathname = remainder && remainder !== "/" ? `/${INTERNAL_ADMIN_SEGMENT}${remainder}` : `/${INTERNAL_ADMIN_SEGMENT}/dashboard`;
    const response = NextResponse.rewrite(url);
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
