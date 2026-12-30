"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSwipeSidebar } from "@/hooks/useSwipeSidebar";
import { LayoutDashboard, UserRound, MessageSquareText, Bell, Activity, BriefcaseBusiness, Package, LifeBuoy, Menu, X, Gift, ChevronLeft, ChevronRight, Sparkles, WalletCards } from "lucide-react";
import ClientSignOutButton from "@/components/client/ClientSignOutButton";
import { NotificationBell } from "@/components/shared/NotificationCentre";
import PushSubscriptionSync from "@/components/shared/PushSubscriptionSync";

const groups = [
  { title: "Workspace", icon: LayoutDashboard, links: [
    { href: "/client/dashboard", label: "Overview", icon: LayoutDashboard },
    { href: "/client/services", label: "Services & projects", icon: Package },
    { href: "/client/finance", label: "Invoices & payments", icon: WalletCards },
    { href: "/workspaces", label: "Collaboration", icon: BriefcaseBusiness },
  ]},
  { title: "Resources", icon: Sparkles, links: [
    { href: "/client/partners", label: "Partner benefits", icon: Sparkles },
  ]},
  { title: "Communication", icon: MessageSquareText, links: [
    { href: "/client/enquiries", label: "Enquiries", icon: MessageSquareText },
    { href: "/client/notifications", label: "Notifications", icon: Bell },
    { href: "/client/support", label: "Support centre", icon: LifeBuoy },
  ]},
  { title: "Your account", icon: UserRound, links: [
    { href: "/client/activity", label: "Activity history", icon: Activity },
    { href: "/client/rewards", label: "Rewards & referrals", icon: Gift },
    { href: "/client/settings", label: "Account settings", icon: UserRound },
  ]},
];

export default function ClientPortalNav({ name, email }: { name: string; email: string }) {
  const [logoUrl,setLogoUrl]=useState("/logo.png");
  const [logoAlt,setLogoAlt]=useState("TGO DevStudio logo");
  useEffect(()=>{let active=true;fetch("/api/public-site-settings",{cache:"no-store"}).then(r=>r.json()).then(d=>{if(active&&d.settings){setLogoUrl(d.settings.logoUrl||"/logo.png");setLogoAlt(d.settings.logoAlt||"TGO DevStudio logo");}}).catch(()=>{});return()=>{active=false}},[]);
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const setMobileOpenSafe = useCallback((open: boolean) => setMobileOpen(open), []);
  const drawerRef = useRef<HTMLElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  useSwipeSidebar(mobileOpen, setMobileOpenSafe, "left", drawerRef, backdropRef, { maxWidth: 320, railWidth: 64, mobileBreakpoint: 1024 });
  const navigation = (mobile = false) => <nav className="space-y-6">
    {groups.map(({ title, links, icon: GroupIcon }) => <section key={title}>
      <p title={title} className={`mb-2 px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-500 ${collapsed && !mobile ? "flex justify-center px-0" : ""}`}>{collapsed && !mobile ? <GroupIcon size={15} className="text-cyan-300"/> : title}</p>
      <div className="space-y-1">{links.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || (href !== "/client/dashboard" && pathname.startsWith(href + "/"));
        return <Link key={href} href={href} onClick={() => mobile && setMobileOpen(false)} aria-current={active ? "page" : undefined}
          className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${active ? "border border-violet-400/25 bg-violet-500/15 text-white shadow-[inset_3px_0_0_#8b5cf6]" : "border border-transparent text-slate-400 hover:bg-white/[.06] hover:text-white"}`}>
          <Icon size={17} className={active ? "text-cyan-300" : "text-slate-500"}/>{(mobile || !collapsed) && <span className="truncate">{label}</span>}
        </Link>;
      })}</div>
    </section>)}
  </nav>;
  return <>
    <PushSubscriptionSync />
    <style>{`@media (min-width: 1024px) { body:has(.tgo-client-sidebar) main { margin-left: 17rem !important; } body:has(.tgo-client-sidebar[data-collapsed="true"]) main { margin-left: 5rem !important; } }`}</style>
    <aside data-collapsed={collapsed} className={`tgo-client-sidebar fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-white/10 bg-[#0b1024]/95 px-4 py-5 backdrop-blur-xl transition-[width] duration-200 lg:flex ${collapsed ? "w-20" : "w-64"}`}>
      <div className={`mb-8 flex items-center ${collapsed ? "justify-center" : "justify-between"} gap-2`}>
      <Link href="/client/dashboard" className="flex min-w-0 items-center gap-3 rounded-xl px-1">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-transparent p-0.5">
          <Image src={logoUrl} alt={logoAlt} width={44} height={44} className="h-full w-full object-contain" unoptimized/>
        </span>
        <span className={collapsed ? "hidden" : "min-w-0"}><span className="block text-sm font-bold text-white">TGO DevStudio</span><span className="block text-[10px] uppercase tracking-[.16em] text-cyan-300">Client workspace</span></span>
      </Link>
      <NotificationBell href="/client/notifications" className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[.04] text-slate-200 hover:bg-white/10"/><button type="button" onClick={() => setCollapsed(value => !value)} aria-label={collapsed ? "Expand client sidebar" : "Collapse client sidebar"} title={collapsed ? "Expand sidebar" : "Collapse sidebar"} className="shrink-0 rounded-lg border border-white/10 p-2 text-slate-300 hover:bg-white/10">{collapsed ? <ChevronRight size={16}/> : <ChevronLeft size={16}/>}</button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">{navigation()}</div>
      <div className="mt-5 border-t border-white/10 pt-4">
        {!collapsed && <><p className="truncate px-2 text-xs font-semibold text-white">{name}</p><p className="mb-3 truncate px-2 text-[10px] text-slate-500">{email}</p></>}
        <ClientSignOutButton/>
      </div>
    </aside>
    <header className="sticky top-0 z-40 flex items-center justify-between border-b border-white/10 bg-[#0b1024]/95 px-4 py-3 backdrop-blur-xl lg:hidden">
      <Link href="/client/dashboard" className="flex items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-transparent p-0.5"><Image src={logoUrl} alt={logoAlt} width={36} height={36} className="h-full w-full object-contain" unoptimized/></span>
        <span><span className="block text-sm font-bold text-white">TGO DevStudio</span><span className="block text-[9px] uppercase tracking-[.15em] text-cyan-300">Client workspace</span></span>
      </Link>
      <div className="flex items-center gap-2"><NotificationBell href="/client/notifications" className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[.04] text-slate-200 hover:bg-white/10" /><ClientSignOutButton/><button type="button" aria-label={mobileOpen ? "Close navigation" : "Open navigation"} aria-expanded={mobileOpen} onClick={() => setMobileOpen(v => !v)} className="rounded-xl border border-white/10 p-2 text-slate-200 hover:bg-white/10">{mobileOpen ? <X size={18}/> : <Menu size={18}/>}</button></div>
    </header>
    {mobileOpen && <div ref={backdropRef} className="fixed inset-0 z-50 bg-[#070b19]/80 backdrop-blur-sm lg:hidden" onClick={() => setMobileOpen(false)}>
      <aside ref={drawerRef} className="flex h-full w-[min(86vw,20rem)] flex-col border-r border-white/10 bg-[#0b1024] p-4 shadow-2xl" onClick={event => event.stopPropagation()}>
        <div className="mb-6 flex items-center justify-between"><span className="text-sm font-bold text-white">Portal navigation</span><button type="button" onClick={() => setMobileOpen(false)} aria-label="Close navigation" className="rounded-lg p-2 text-slate-300 hover:bg-white/10"><X size={18}/></button></div>
        <div className="min-h-0 flex-1 overflow-y-auto">{navigation(true)}</div>
        <div className="mt-5 border-t border-white/10 pt-4"><p className="truncate text-xs font-semibold text-white">{name}</p><p className="mb-3 truncate text-[10px] text-slate-500">{email}</p><ClientSignOutButton/></div>
      </aside>
    </div>}
  </>;
}
