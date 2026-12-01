import { NextRequest, NextResponse } from "next/server";
import { verifyRequestOrigin, csrfRejectionResponse } from "@/lib/security/csrf";
import { verifyAccessToken } from "@/lib/auth/jwt";
import { logAuditAction } from "@/lib/audit/logAction";
import jwt from "jsonwebtoken";
import { connectToDatabase } from "@/lib/db";
import PrelaunchControl from "@/models/PrelaunchControl";

const INTERNAL_ADMIN_SEGMENT = "admin";
const STATE_CHANGING_METHODS = ["POST", "PUT", "PATCH", "DELETE"];

// Public-facing submission endpoints are never attributed to a logged-in admin,
// so they're excluded from the admin audit log (visitor analytics covers public activity instead).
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

  const currentPathHeader = new Headers();
  currentPathHeader.set("x-current-path", pathname + request.nextUrl.search);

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
          // Fire-and-forget: never let audit logging delay or affect the actual request.
          logAuditAction({
            actorId: payload.userId,
            method: request.method,
            path: pathname,
          }).catch(() => {});
        } catch {
          // Invalid/expired token — nothing to log, request proceeds normally.
        }
      }
    }

    return NextResponse.next();
  }

  // Keep the campaign and access-exchange routes public. All other HTML pages,
  // including the Founder, team and client portals, require this device's grant.
  const publicGatePaths = ["/prelaunch", "/page-locked", "/preview-access"];
  const isPublicGatePath = publicGatePaths.some((path) => pathname === path || pathname.startsWith(path + "/"));
  const isStaticAsset = /\.(?:avif|css|gif|ico|jpe?g|js|json|map|png|svg|txt|webmanifest|webp|woff2?|ttf|xml)$/i.test(pathname) || ["/opengraph-image", "/twitter-image", "/apple-icon", "/icon"].includes(pathname);

  if (!isPublicGatePath && !isStaticAsset && process.env.PRELAUNCH_GATE_ENABLED !== "false") {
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
    } else if (token) {
      validDevice = false;
    }

    if (!validDevice) {
      const url = request.nextUrl.clone();
      url.pathname = "/page-locked";
      url.search = "";
      url.searchParams.set("next", pathname + request.nextUrl.search);
      const response = NextResponse.redirect(url);
      if (token) response.cookies.delete("tgo_founder_device_access");
      return response;
    }
  }

  const adminPath = process.env.ADMIN_PATH || "command-deck";

  if (!adminPath) {
    return NextResponse.next();
  }

  const normalizedAdminPath = adminPath.startsWith("/") ? adminPath : `/${adminPath}`;

  if (
    pathname === `/${INTERNAL_ADMIN_SEGMENT}` ||
    pathname.startsWith(`/${INTERNAL_ADMIN_SEGMENT}/`)
  ) {
    return new NextResponse(null, { status: 404 });
  }

  if (pathname === normalizedAdminPath || pathname.startsWith(`${normalizedAdminPath}/`)) {
    const remainder = pathname.slice(normalizedAdminPath.length);
    const url = request.nextUrl.clone();
    url.pathname = `/${INTERNAL_ADMIN_SEGMENT}${remainder}`;
    const response = NextResponse.rewrite(url);
    response.headers.set("x-current-path", pathname + request.nextUrl.search);
    return response;
  }

  const passthroughResponse = NextResponse.next();
  passthroughResponse.headers.set("x-current-path", pathname + request.nextUrl.search);
  return passthroughResponse;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
