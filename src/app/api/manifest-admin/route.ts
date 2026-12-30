import { getPublicSiteSettings } from "@/lib/publicSite/getPublicSiteSettings";
import { NextResponse } from "next/server";
import { getAdminBasePath } from "@/lib/adminPath";

export async function GET() {
  const settings = await getPublicSiteSettings();
  const brandLogo = settings?.logoUrl || "/logo.png";
  const basePath = `${getAdminBasePath()}/`;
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
    theme_color: "#0A102A",
    categories: ["business", "productivity"],
    icons: [
      { src: brandLogo, sizes: "any", purpose: "any" },
      { src: brandLogo, sizes: "any", purpose: "any maskable" }
    ]
  }, { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=120" } });
}
