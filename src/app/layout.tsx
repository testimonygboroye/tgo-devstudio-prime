import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { JetBrains_Mono } from "next/font/google";
import "./globals.css";
import "./hero-offline-visual-fixes.css";
import SeoSchemas from "@/components/shared/SeoSchemas";
import { ThemeProvider } from "@/components/shared/ThemeProvider";
import { LanguageProvider } from "@/lib/i18n/LanguageContext";
import ServiceWorkerRegistration from "@/components/shared/ServiceWorkerRegistration";
import PWAInstallPromptCapture from "@/components/shared/PWAInstallPromptCapture";
import PWALaunchExperience from "@/components/shared/PWALaunchExperience";
import NetworkStatus from "@/components/shared/NetworkStatus";
import PublicNavigationScrollReset from "@/components/shared/PublicNavigationScrollReset";
import GlobalScrollControls from "@/components/shared/GlobalScrollControls";
import PlatformToastHost from "@/components/shared/PlatformToastHost";
import SiteAccessGuard from "@/components/shared/SiteAccessGuard";
import { getServerLocale } from "@/lib/i18n/serverLocale";
import { RTL_LOCALES } from "@/lib/i18n/config";
import { getSiteUrl } from "@/lib/siteUrl";
import { getPublicSiteSettings } from "@/lib/publicSite/getPublicSiteSettings";

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const PRIMARY_GOOGLE_VERIFICATION =
  process.env.GOOGLE_SITE_VERIFICATION_VERCEL ||
  "xL7vg5zAQMqoO3geCs_YO0EK23xm71OCahP7UvyCpZo";

co¶»§q«^