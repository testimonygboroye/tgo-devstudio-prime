import { getPublicSiteSettings } from "@/lib/publicSite/getPublicSiteSettings";
import { NextResponse } from "next/server";

export async function GET() {
  const settings = await getPublicSiteSettings();
  const brandLogo = settings?.logoUrl || "/logo.png";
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
    theme_color: "#0A102A",
    categories: ["business", "productivity"],
    icons: [
      { src: brandLogo, sizes: "any", purpose: "any" },
      { src: brandLogo, sizes: "any", purpose: "any maskable" }
    ]
  }, { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=120" } });
}
