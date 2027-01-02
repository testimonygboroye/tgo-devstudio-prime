import type { Metadata } from "next";
import type { CSSProperties } from "react";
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

const EXISTING_GOOGLE_VERIFICATION =
  process.env.GOOGLE_SITE_VERIFICATION ||
  "g7RX7-eoPACihWjJckfBIfFsgo8jnXz2iTpegqH56nA";

export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = getSiteUrl();
  const siteSettings = await getPublicSiteSettings();
  const brandName = siteSettings?.brandName || "TGO DevStudio";
  const siteTitle = siteSettings?.siteTitle || "TGO DevStudio Prime";
  const siteDescription = siteSettings?.siteDescription || "TGO DevStudio builds premium software, websites, apps, SaaS platforms, AI systems, cloud solutions, and custom digital products.";
  const faviconUrl = siteSettings?.faviconUrl || "/favicon.png";
  const socialImageUrl = siteSettings?.openGraphImageUrl || "/opengraph-image";

  return {
    metadataBase: new URL(siteUrl),

    title: {
      default: siteTitle,
      template: "%s | " + brandName,
    },

    description: siteDescription,

    applicationName: brandName,

    keywords: [
      "TGO DevStudio",
      "TGO DevStudio Prime",
      "TGO software engineering",
      "TGO DevStudio Nigeria",
      "full-stack software engineering",
      "custom software development",
      "software engineering company",
      "software development company",
      "web development",
      "website development",
      "web application development",
      "mobile app development",
      "Android app development",
      "iOS app development",
      "SaaS development",
      "software consulting",
      "technology consulting",
      "digital product development",
      "product engineering",
      "AI development",
      "cloud engineering",
      "cybersecurity",
      "DevOps",
      "API development",
      "database engineering",
      "Nigeria software company",
      "African software company",
    ],

    authors: [
      {
        name: brandName,
        url: siteUrl,
      },
    ],

    creator: brandName,
    publisher: brandName,

    manifest: "/api/manifest-public",

    icons: {
      icon: [
        { url: faviconUrl },
        {
          url: "/icon.png",
          type: "image/png",
          sizes: "192x192",
        },
        {
          url: "/icons/icon-192x192.png",
          type: "image/png",
          sizes: "192x192",
        },
        {
          url: "/icons/icon-512x512.png",
          type: "image/png",
          sizes: "512x512",
        },
      ],
      shortcut: faviconUrl,
      apple: [
        {
          url: "/apple-icon.png",
          type: "image/png",
          sizes: "180x180",
        },
        {
          url: "/icons/apple-touch-icon.png",
          type: "image/png",
          sizes: "180x180",
        },
      ],
    },

    openGraph: {
      siteName: brandName,
      title: siteTitle,
      description: siteDescription,
      type: "website",
      images: [
        {
          url: socialImageUrl,
          alt: siteTitle,
        },
      ],
    },

    twitter: {
      card: "summary_large_image",
      title: siteTitle,
      description: siteDescription,
      images: [socialImageUrl],
    },

    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },

    other: {
      "fb:app_id": "2134239190472228",
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [locale, siteSettings] = await Promise.all([getServerLocale(), getPublicSiteSettings()]);

  const dir = RTL_LOCALES.includes(locale)
    ? "rtl"
    : "ltr";
  const brandStyle = {
    "--color-base-950": siteSettings?.brandPrimaryColor || "#0A102A",
    "--color-brand-violet-600": siteSettings?.brandSecondaryColor || "#5B2EE8",
    "--color-brand-violet-500": siteSettings?.brandSecondaryAccentColor || "#6C3CE9",
    "--color-brand-cyan-400": siteSettings?.brandAccentColor || "#2EC5F0",
    "--color-brand-cyan-300": siteSettings?.brandAccentSoftColor || "#22D3EE",
    "--color-neutral-100": siteSettings?.brandTextColor || "#FFFFFF",
    "--font-display": (siteSettings?.brandHeadingFont || "Cabinet Grotesk") + ", sans-serif",
    "--font-body": (siteSettings?.brandBodyFont || "Satoshi") + ", sans-serif",
  } as CSSProperties;

  return (
    <html
      lang={locale}
      dir={dir}
      style={brandStyle}
      className={jetbrainsMono.variable}
      suppressHydrationWarning
    >
      <head>
        <meta
          name="google-site-verification"
          content={PRIMARY_GOOGLE_VERIFICATION}
        />
        <meta
          name="google-site-verification"
          content={EXISTING_GOOGLE_VERIFICATION}
        />
        <meta
          name="theme-color"
          content="#0A102A"
        />

        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('tgo-theme')||'dark';document.documentElement.setAttribute('data-theme',t);}catch(e){}})();(function(){if(window.__tgoBeforeInstallPromptCapture)return;window.__tgoBeforeInstallPromptCapture=true;window.__tgoDeferredInstallPrompt=null;window.addEventListener('beforeinstallprompt',function(event){event.preventDefault();window.__tgoDeferredInstallPrompt=event;window.dispatchEvent(new Event('tgo-beforeinstallprompt'));});})();`,
          }}
        />

        <link
          rel="preconnect"
          href="https://api.fontshare.com"
        />

        <link
          href="https://api.fontshare.com/v2/css?f[]=cabinet-grotesk@800,700,500&f[]=satoshi@400,500,700&display=swap"
          rel="stylesheet"
        />
      </head>

      <body suppressHydrationWarning>
        <ThemeProvider>
          <LanguageProvider>
            <SeoSchemas />
            <ServiceWorkerRegistration />
            <PWAInstallPromptCapture />
            <PWALaunchExperience />
            <NetworkStatus />
            <PublicNavigationScrollReset />
            <PlatformToastHost />
            <GlobalScrollControls />
            <SiteAccessGuard />
            {children}
          </LanguageProvider>
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  );
}
