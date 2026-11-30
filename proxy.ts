import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";

const PRELAUNCH_PATH = "/prelaunch";
const LOCKED_PATH = "/page-locked";
const ACCESS_PATH = "/preview-access";
const ACCESS_API_PATH = "/api/prelaunch-access";
const COOKIE_NAME = "tgo_prelaunch_preview";

function isPublicAsset(pathname: string) {
  return (
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    pathname === "/manifest.json" ||
    pathname === "/opengraph-image" ||
    pathname === "/twitter-image" ||
    /\\.(?:avif|css|gif|ico|jpe?g|js|map|png|svg|txt|webp|woff2?|ttf|xml)$/i.test(pathname)
  );
}

export function proxy(request: NextRequest) {
  if (process.env.PRELAUNCH_GATE_ENABLED === "false") {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;

  // Campaign pages, the short explanatory interstitial, private unlock flow,
  // APIs and static assets remain reachable. API routes retain their own auth.
  if (
    pathname === PRELAUNCH_PATH ||
    pathname.startsWith(PRELAUNCH_PATH + "/") ||
    pathname === LOCKED_PATH ||
    pathname === ACCESS_PATH ||
    pathname.startsWith(ACCESS_PATH + "/") ||
    pathname === ACCESS_API_PATH ||
    pathname.startsWith("/api/") ||
    isPublicAsset(pathname)
  ) {
    return NextResponse.next();
  }

  const secret = process.env.PRELAUNCH_ACCESS_SECRET;
  const token = request.cookies.get(COOKIE_NAME)?.value;

  if (secret && token) {
    try {
      jwt.verify(token, secret, {
        algorithms: ["HS256"],
        issuer: "tgo-devstudio",
        audience: "tgo-devstudio-preview",
      });
      return NextResponse.next();
    } catch {
      // Invalid or expired preview sessions are treated as public visitors.
    }
  }

  const destination = request.nextUrl.clone();
  destination.pathname = LOCKED_PATH;
  destination.search = "";
  destination.searchParams.set("returnTo", pathname + request.nextUrl.search);
  destination.hash = "";
  return NextResponse.redirect(destination, 307);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
