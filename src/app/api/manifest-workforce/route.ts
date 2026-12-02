import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    id: "/workforce/",
    name: "TGO DevStudio Workforce Portal",
    short_name: "TGO Workforce",
    description: "Your secure TGO DevStudio workforce workspace for tasks, profile, onboarding and team collaboration.",
    start_url: "/workforce/login?source=pwa",
    scope: "/workforce/",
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
