import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";

const PRELAUNCH_PATH = "/prelaunch";
const ACCESS_PATH = "/preview-access";
const ACCESS_API_PATH = "/api/prelaunch-access";
const COOKIE_NAME = "tgo_prelaunch_preview";

function isPublicAsset(pathname: string) {
  return (
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    pathname === "/opengraph-image" ||
    /\.(?:avif|css|gif|ico|jpe?g|js|map|png|svg|txt|webp|woff2?)$/i.test(pathname)
  );
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname === PRELAUNCH_PATH ||
    pathname === ACCESS_PATH ||
    pathname === ACCESS_API_PATH ||
    isPublicAsset(pathname)
  ) {
    return NextResponse.next();
  }

  const secret = process.env.PRELAUNCH_ACCESS_SECRET;
  const token = request.cookies.get(COOKIE_NAME)?.value;

  if (secret && token) {
    try {
      jwt.verify(token, secret, {
        issuer: "tgo-devstudio",
        audience: "tgo-devstudio-preview",
      });
      return NextResponse.next();
    } catch {
      // Invalid or expired preview sessions are treated as public visitors.
    }
  }

  const destination = request.nextUrl.clone();
  destination.pathname = PRELAUNCH_PATH;
  destination.search = "";
  return NextResponse.redirect(destination, 307);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
