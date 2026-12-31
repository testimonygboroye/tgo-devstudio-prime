"use client";
import {usePathname} from "next/navigation";
import SiteHeader from "@/components/public/SiteHeader";
import SiteFooter from "@/components/public/SiteFooter";
import SocialFloatingButton from "@/components/public/SocialFloatingButton";
import AIChatWidget from "@/components/shared/AIChatWidget";
import type { PublicSiteChromeSettings } from "@/lib/publicSite/types";
export default function ClientPortalFrame({children,settings}:{children:React.ReactNode;settings:PublicSiteChromeSettings|null}){
 const pathname=usePathname();
 const authPage=pathname==="/client"||pathname.startsWith("/client/login")||pathname.startsWith("/client/register")||pathname.startsWith("/client/verify-email");
 return <>{authPage&&<SiteHeader settings={settings}/ >}{children}<SiteFooter settings={settings}/>{!authPage&&<SocialFloatingButton settings={settings ? {...settings,socialLinks:settings.clientPortalSocialLinks} : null}/>}<AIChatWidget scope="client" showLauncher={false}/></>;
}
