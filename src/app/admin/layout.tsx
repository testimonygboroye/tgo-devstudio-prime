import type { Metadata } from "next";
import AnalyticsTracker from "@/components/public/AnalyticsTracker";
export const metadata: Metadata = {
  applicationName: "TGO DevStudio Admin",
  manifest: "/api/manifest-admin",
  appleWebApp: { capable: true, title: "TGO Admin", statusBarStyle: "black-translucent" },
};
export default async function AdminRootLayout({children}:{children:React.ReactNode}) {
 return <div className="tgo-admin-root">{children}<AnalyticsTracker surface="admin" /></div>;
}
