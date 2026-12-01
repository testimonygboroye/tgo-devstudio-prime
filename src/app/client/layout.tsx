import type { ReactNode } from "react";
import ClientPortalFrame from "@/components/client/ClientPortalFrame";
import GlobalAITextRefiner from "@/components/admin/GlobalAITextRefiner";
import { getPublicSiteSettings } from "@/lib/publicSite/getPublicSiteSettings";
export const metadata={robots:{index:false,follow:false,noarchive:true}};
export default async function ClientPortalLayout({children}:{children:ReactNode}){const settings=await getPublicSiteSettings();return <><ClientPortalFrame settings={settings}>{children}</ClientPortalFrame><GlobalAITextRefiner allowRememberPreference={false}/></>;}
