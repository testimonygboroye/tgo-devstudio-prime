import type { Metadata } from "next";
import "./(shell)/admin-premium.css";
export const metadata: Metadata = {
  applicationName: "TGO DevStudio Admin",
  manifest: "/api/manifest-admin",
  appleWebApp: { capable: true, title: "TGO Admin", statusBarStyle: "black-translucent" },
};
export default async function AdminRootLayout({children}:{children:React.ReactNode}) {
 return <div data-tgo-admin-root className="min-h-dvh">{children}</div>;
}
