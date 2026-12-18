import type { Metadata } from "next";
import type { ReactNode } from "react";
import ClientPortalFrame from "@/components/client/ClientPortalFrame";
import AnalyticsTracker from "@/components/public/AnalyticsTracker";
import { getPublicSiteSettings } from "@/lib/publicSite/getPublicSiteSettings";
export const metadata: Metadata = {
  title: "Client Portal | TGO DevStudio",
  applicationName: "TGO DevStudio Client Portal",
  manifest: "/api/manifest-client",
  robots: { index: false, follow: false, noarchive: true },
  appleWebApp: { capable: true, title: "TGO Client", statusBarStyle: "black-translucent" },
};
export default async function ClientPortalLayout({children}:{children:ReactNode}){const settings=await getPublicSiteSettings();return <><ClientPortalFrame settings={settings}>{children}</ClientPortalFrame><AnalyticsTracker surface="client" /></>; }
