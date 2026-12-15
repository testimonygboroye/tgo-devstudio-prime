import type { Metadata } from "next";
import { getServerSession } from "@/lib/auth/serverSession";
import SettingsNavigation from "@/components/settings/SettingsNavigation";
import InstallPortalApp from "@/components/shared/InstallPortalApp";
import ScrollNavigationSettings from "@/components/settings/ScrollNavigationSettings";
import { getServerLocale } from "@/lib/i18n/serverLocale";
import { createTranslator } from "@/lib/i18n/translationHelper";

export const metadata:Metadata={title:"Preferences | TGO DevStudio Prime",description:"Manage your language and appearance preferences for TGO DevStudio Prime.",alternates:{canonical:"/settings"}};

export default async function PublicSettingsPage(){
 const [locale,session]=await Promise.all([getServerLocale(),getServerSession()]);
 const t=createTranslator(locale);
 return(
  <main className="public-settings-page"><div className="home-container public-settings-container">
   <header className="public-settings-header"><span className="eyebrow-label">{t("common.settings")} · YOUR EXPERIENCE</span><h1>Make the site<br/><em>feel like yours.</em></h1><p>Personalise your browsing experience with your preferred language and appearance.</p></header>
   <section className="public-settings-panel"><div className="public-settings-panel-heading"><span className="eyebrow-label">Preferences</span><h2>Language &amp; appearance</h2><p>Your choices are used to make future visits more comfortable.</p></div><SettingsNavigation basePath="/settings"/></section><section className="public-settings-panel mt-5"><div className="public-settings-panel-heading"><span className="eyebrow-label">Page navigation</span><h2>Scroll controls</h2><p>Set the movement speed independently for the public website’s Back to Top and Go to Bottom controls.</p></div><ScrollNavigationSettings portal="public" title="Public website scroll speed" canEdit={Boolean(session?.role?.isFounderRole)}/></section><section className="public-settings-panel mt-5"><div className="public-settings-panel-heading"><span className="eyebrow-label">Install</span><h2>Public website app</h2><p>Add TGO DevStudio to this device for a quicker, app-like experience.</p></div><InstallPortalApp label="Install Public Website"/></section>
  </div></main>
 );
}
