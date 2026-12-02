import { NextResponse } from "next/server";

export async function GET() {
  const adminPath = process.env.ADMIN_PATH || "command-deck";
  const basePath = `/${adminPath}/`;
  return NextResponse.json({
    id: basePath,
    name: "TGO DevStudio Administration",
    short_name: "TGO Admin",
    description: "Private founder and administration workspace for TGO DevStudio Prime.",
    start_url: `${basePath}dashboard?source=pwa`,
    scope: basePath,
    display: "standalone",
    orientation: "any",
    background_color: "#0A102A",
    theme_color: "#5B2EE8",
    categories: ["business", "productivity"],
    icons: [
      { src: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png", purpose: "maskable" }
    ]
  }, { headers: { "Cache-Control": "public, max-age=3600" } });
}
