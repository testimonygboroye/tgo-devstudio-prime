import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { getPublicSiteSettings } from "@/lib/publicSite/getPublicSiteSettings";
import { LayoutDashboard, ClipboardCheck, UserRoundCog, CalendarCheck, BriefcaseBusiness, Settings2, ArrowLeft, Bell, Bot } from "lucide-react";
import { getAdminBasePath } from "@/lib/adminPath";
import AnalyticsTracker from "@/components/public/AnalyticsTracker";
import AIChatWidget from "@/components/shared/AIChatWidget";

export const metadata: Metadata = { title: "Workforce Portal | TGO DevStudio", applicationName: "TGO DevStudio Workforce Portal", manifest: "/api/manifest-workforce", robots: { index: false, follow: false }, appleWebApp: { capable: true, title: "TGO Workforce", statusBarStyle: "black-translucent" } };

const links = [
  { href: "/workforce", label: "My workspace", icon: LayoutDashboard },
  { href: "/workforce/onboarding", label: "Onboarding", icon: ClipboardCheck },
  { href: "/workforce/profile", label: "My profile", icon: UserRoundCog },
  { href: "/workforce/settings", label: "Settings", icon: Settings2 },
  { href: "/workforce/notifications", label: "Notifications", icon: Bell },
  { href: "/workforce/ai", label: "AI assistant", icon: Bot },
  { href: "/workforce/reviews", label: "Performance", icon: CalendarCheck },
  { href: "/workspaces", label: "Team collaboration", icon: BriefcaseBusiness },
];

export default async function WorkforceLayout({ children }: { children: React.ReactNode }) {
  const settings=await getPublicSiteSettings();
  return <div className="min-h-dvh bg-[var(--bg-page)] text-[var(--text-primary)]">
    <AnalyticsTracker surface="admin" />
    <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/workforce" className="flex min-w-0 items-center gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-white/5 p-1"><Image src={settings?.logoUrl||"/logo.png"} alt={settings?.logoAlt||"TGO DevStudio logo"} width={40} height={40} unoptimized className="h-full w-full object-contain"/></span><span className="min-w-0"><span className="block break-words text-sm font-bold">TGO DevStudio</span><span className="block text-[10px] font-semibold uppercase tracking-[.18em] text-cyan-400">Workforce Portal</span></span></Link>
        <div className="flex items-center gap-2"><Link href={getAdminBasePath()+"/dashboard"} className="shrink-0 rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:border-cyan-400/40">Administration <ArrowLeft size={13} className="ml-1 inline"/></Link></div>
      </div>
    </header>
    <div className="mx-auto grid max-w-[1600px] gap-6 px-4 py-5 sm:px-6 md:grid-cols-[230px_minmax(0,1fr)] md:py-7">
      <aside className="h-fit rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
        <p className="px-3 pb-2 pt-1 text-[10px] font-bold uppercase tracking-[.18em] text-[var(--text-muted)]">Workspace navigation</p>
        <nav aria-label="Workforce portal navigation" className="grid grid-cols-2 gap-1 md:grid-cols-1">
          {links.map(({href,label,icon:Icon})=><Link key={href} href={href} className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold text-[var(--text-secondary)] transition hover:bg-[var(--bg-surface-2)] hover:text-cyan-300"><Icon size={16}/>{label}</Link>)}
        </nav>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
    <footer className="border-t border-[var(--border-subtle)] px-4 py-5 text-center text-xs text-[var(--text-muted)]">TGO DevStudio Prime · Secure Workforce Environment</footer>
    <AIChatWidget scope="workforce" showLauncher/>
  </div>;
}