import { getPublicSiteSettings } from "@/lib/publicSite/getPublicSiteSettings";
import { NextResponse } from "next/server";

export async function GET() {
  const settings = await getPublicSiteSettings();
  const brandLogo = settings?.logoUrl || "/logo.png";
  return NextResponse.json({
    id: "/client/",
    name: "TGO DevStudio Client Portal",
    short_name: "TGO Client",
    description: "Your secure TGO DevStudio client workspace for projects, messages, approvals and deliverables.",
    start_url: "/client/login?source=pwa",
    scope: "/client/",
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
