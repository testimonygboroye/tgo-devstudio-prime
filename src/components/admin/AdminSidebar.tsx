"use client";
import NextImage from "next/image";

import { useState, useEffect, useCallback, useRef } from "react";
import { useSwipeSidebar } from "@/hooks/useSwipeSidebar";
import PlatformConfirmDialog from "@/components/shared/PlatformConfirmDialog";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Bot,
  Contact,
  MessageSquare,
  ShieldCheck,
  Crown,
  Network,
  Image,
  WalletCards,
  LogOut,
  ChevronLeft,
  ChevronRight,
  PlugZap,
  Megaphone,
  Search,
  Eye,
} from "lucide-react";

interface AdminSidebarProps {
  userName: string;
  userEmail: string;
  roleName: string;
  basePath: string;
  isFounder: boolean;
}

const NAV_GROUPS = [
  { title: "Overview", items: [
    { label: "Dashboard", hrefSuffix: "/dashboard", icon: LayoutDashboard, badgeKey: null },
  ]},
  { title: "Founder & Intelligence", items: [
    { label: "Founder Control Centre", hrefSuffix: "/platform", icon: Crown, badgeKey: null },
    { label: "Visitor Analytics", hrefSuffix: "/analytics", icon: Eye, badgeKey: null },
  ]},
  { title: "AI & Automation", items: [
    { label: "AI Command Centre", hrefSuffix: "/ai-workforce", icon: Bot, badgeKey: null },
  ]},
  { title: "Growth & Marketing", items: [
    { label: "Growth & Marketing", hrefSuffix: "/growth-marketing", icon: Megaphone, badgeKey: null },
  ]},
  { title: "Sales & Client Relations", items: [
    { label: "Sales & Client Relations", hrefSuffix: "/sales-client-relations", icon: Contact, badgeKey: null },
  ]},
  { title: "Communications & Support", items: [
    { label: "Communications & Support", hrefSuffix: "/communications", icon: MessageSquare, badgeKey: null },
  ]},
  { title: "People & Operations", items: [
    { label: "People & Operations", hrefSuffix: "/people-operations", icon: Network, badgeKey: null },
  ]},
  { title: "Finance & Integrations", items: [
    { label: "Finance & Payments", hrefSuffix: "/finance", icon: WalletCards, badgeKey: null },
    { label: "Integration Centre", hrefSuffix: "/integrations", icon: PlugZap, badgeKey: null },
  ]},
  { title: "Website & Creative Studio", items: [
    { label: "Prelaunch Control", hrefSuffix: "/prelaunch", icon: Megaphone, badgeKey: null },
    { label: "Website Access Control", hrefSuffix: "/website-access", icon: ShieldCheck, badgeKey: null },
    { label: "Scheduled Access Operations", hrefSuffix: "/website-access/scheduled", icon: Network, badgeKey: null },
    { label: "Domain Routing", hrefSuffix: "/host-routing", icon: PlugZap, badgeKey: null },
    { label: "Content Studio", hrefSuffix: "/content-studio", icon: Image, badgeKey: null },
  ]},
  { title: "Security, Compliance & Administration", items: [
    { label: "Security & Administration", hrefSuffix: "/security-administration", icon: ShieldCheck, badgeKey: null },
  ]},
] as const;

const NAV_ROUTE_ALIASES: Record<string, string> = {
  "/executive-intelligence": "/platform",
  "/businesses": "/platform",
  "/business-roles": "/platform",
  "/ai-workforce/chatbots": "/ai-workforce",
  "/growth": "/growth-marketing",
  "/seo": "/growth-marketing",
  "/engagement": "/growth-marketing",
  "/clients": "/sales-client-relations",
  "/client-enquiries": "/sales-client-relations",
  "/commercial": "/sales-client-relations",
  "/book-a-call": "/sales-client-relations",
  "/contact": "/sales-client-relations",
  "/messages": "/communications",
  "/support": "/communications",
  "/newsletter": "/communications",
  "/workforce": "/people-operations",
  "/users": "/people-operations",
  "/invites": "/people-operations",
  "/applications": "/people-operations",
  "/operations": "/people-operations",
  "/operations/payroll": "/people-operations",
  "/operations/training": "/people-operations",
  "/operations/documents": "/people-operations",
  "/workspaces": "/people-operations",
  "/roles": "/people-operations",
  "/prelaunch": "/prelaunch",
  "/founder-operations": "/website-access/scheduled",
  "/home-settings": "/content-studio",
  "/pages": "/content-studio",
  "/public-pages": "/content-studio",
  "/site-settings": "/content-studio",
  "/services": "/content-studio",
  "/commercial-catalogue": "/content-studio",
  "/case-studies": "/content-studio",
  "/process": "/content-studio",
  "/team": "/content-studio",
  "/blog": "/content-studio",
  "/careers": "/content-studio",
  "/faq-items": "/content-studio",
  "/reviews": "/content-studio",
  "/stack-items": "/content-studio",
  "/media": "/content-studio",
  "/homepage-media": "/content-studio",
  "/media-collections": "/content-studio",
  "/security": "/security-administration",
  "/privacy-requests": "/security-administration",
  "/audit-log": "/security-administration",
  "/settings": "/security-administration",
  "/help": "/security-administration",
  "/help-articles": "/security-administration",
  "/availability": "/security-administration",
};

const NAV_SEARCH_TERMS: Record<string, string[]> = {
  "/prelaunch": ["prelaunch", "launch page", "lock page", "countdown", "founder device access", "clear authorised devices", "campaign content"],
  "/website-access": ["website access", "lock website", "unlock website", "site lock", "access key", "authorized access", "schedule website lock"],
  "/website-access/scheduled": ["scheduled access operations", "scheduled site lock", "scheduled unlock", "cancel site lock", "edit lock schedule"],
  "/host-routing": ["domain routing", "vercel", "render", "netlify", "redirect", "host failover", "website access", "website domains"],
  "/platform": ["founder control centre", "executive intelligence", "business ecosystem", "business roles", "permissions", "visitor analytics", "conversion analytics", "governance", "strategy"],
  "/ai-workforce": ["ai employees", "ai workforce", "agents", "automation", "tasks", "delegation", "provider connections", "ai performance", "chatbot", "assistant", "public assistant", "client assistant", "admin assistant", "knowledge base"],
  "/growth-marketing": ["marketing", "sales", "seo", "search", "campaigns", "growth", "referrals", "rewards", "loyalty", "engagement"],
  "/ai-workforce/chatbots": ["chatbot", "assistant", "public assistant", "client assistant", "admin assistant", "knowledge base"],
  "/sales-client-relations": ["clients", "client management", "enquiries", "contact submissions", "book a call", "commercial", "sales", "delivery", "proposals", "contracts", "projects"],
  "/communications": ["messages", "conversations", "support", "tickets", "newsletter", "whatsapp", "internal communication", "ai task conversations"],
  "/people-operations": ["workforce", "employees", "users", "access", "invitations", "recruitment", "applications", "business operations", "payroll", "compensation", "training", "documents", "vault", "workspaces", "roles"],
  "/commercial-catalogue": ["commercial catalogue","service families","service categories","packages","pricing","promotions","benchmarks"],
  "/content-studio": ["homepage", "site pages", "legal", "accessibility", "privacy policy", "terms", "cookies", "landing pages", "services", "case studies", "process", "team", "blog", "careers", "faqs", "reviews", "technology stack", "media library", "homepage media", "media collections", "advertising"],
  "/security-administration": ["security", "two factor", "2fa", "privacy", "requests", "audit", "settings", "theme", "language", "notifications", "help", "guide", "knowledge base", "availability"],
};

export default function AdminSidebar({
  userName,
  userEmail,
  roleName,
  basePath,
  isFounder,
}: AdminSidebarProps) {
  const [logoUrl,setLogoUrl]=useState("/logo.png");
  useEffect(()=>{let active=true;fetch("/api/public-site-settings",{cache:"no-store"}).then(r=>r.json()).then(d=>{if(active&&d.settings?.logoUrl)setLogoUrl(d.settings.logoUrl)}).catch(()=>{});return()=>{active=false}},[]);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const setMobileOpen = useCallback((open: boolean) => setIsMobileOpen(open), []);
  const drawerRef = useRef<HTMLElement>(null);
  const backdropRef = useRef<HTMLButtonElement>(null);
  useSwipeSidebar(isMobileOpen, setMobileOpen, "left", drawerRef, backdropRef, { maxWidth: 304, railWidth: 64, mobileBreakpoint: 768 });
  const pathname = usePathname();
  const router = useRouter();
  const collapsed = (isCollapsed || isMobileViewport) && !isMobileOpen;

  const basePathSegment = basePath;
  const resolveNavHref = (item: { hrefSuffix: string }) => `${basePathSegment}${item.hrefSuffix}`;
  const [navQuery, setNavQuery] = useState("");
  const normalizedQuery = navQuery.trim().toLowerCase();
  const visibleGroups = NAV_GROUPS
    .filter((group) => (group.title !== "Founder & Intelligence" && group.title !== "AI & Automation" && group.title !== "Growth & Marketing" && group.title !== "Finance & Integrations") || isFounder)
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        const matchesQuery = !normalizedQuery ||
          group.title.toLowerCase().includes(normalizedQuery) ||
          item.label.toLowerCase().includes(normalizedQuery) ||
          (NAV_SEARCH_TERMS[item.hrefSuffix] || []).some((term) => term.includes(normalizedQuery));
        return (isFounder || item.hrefSuffix !== "/prelaunch") && matchesQuery;
      }),
    }))
    .filter((group) => group.items.length > 0);
  const directActiveHref = visibleGroups
    .flatMap((group) => group.items.map(resolveNavHref))
    .filter((href) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((a, b) => b.length - a.length)[0];
  const aliasRoute = Object.keys(NAV_ROUTE_ALIASES)
    .filter((route) => pathname === route || pathname.startsWith(`${route}/`))
    .sort((a, b) => b.length - a.length)[0];
  const activeHref = directActiveHref || (aliasRoute ? `${basePathSegment}${NAV_ROUTE_ALIASES[aliasRoute]}` : "");

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const syncViewport = () => setIsMobileViewport(media.matches);
    syncViewport();
    media.addEventListener("change", syncViewport);
    return () => media.removeEventListener("change", syncViewport);
  }, []);

  useEffect(() => {
    const toggle = () => {
      if (window.matchMedia("(max-width: 767px)").matches) setIsMobileOpen(open => !open);
      else setIsCollapsed(value => !value);
    };
    window.addEventListener("tgo:admin-sidebar-toggle", toggle);
    return () => window.removeEventListener("tgo:admin-sidebar-toggle", toggle);
  }, []);

  async function handleLogout() {
    if (logoutBusy) return;
    setLogoutBusy(true);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Logout could not be completed.");
      setLogoutConfirmOpen(false);
      router.replace(`${basePathSegment}/login`);
    } finally { setLogoutBusy(false); }
  }

  return (
    <>
      <div className="relative z-20 h-full w-16 shrink-0 md:w-auto">
      <button ref={backdropRef} type="button" aria-label="Close admin navigation" onClick={() => setIsMobileOpen(false)} className={`fixed inset-0 z-[60] bg-black/60 transition-opacity duration-150 md:hidden ${isMobileOpen ? "opacity-100" : "pointer-events-none opacity-0"}`} />
      <aside ref={drawerRef}
        className={`tgo-admin-sidebar fixed inset-y-0 left-0 z-[70] flex h-dvh w-16 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-[width] duration-150 ease-out md:static md:z-auto md:h-full md:shrink-0 ${isMobileOpen ? "w-[min(19rem,86vw)]" : "w-16"} ${collapsed ? "md:w-20" : "md:w-72"}`}
      >
      <div className="tgo-admin-brand flex flex-shrink-0 items-center justify-between px-5 py-5 border-b border-[var(--border-subtle)]">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md border border-white/10 bg-white/5 p-0.5"><NextImage src={logoUrl} alt="TGO DevStudio logo" width={32} height={32} unoptimized className="h-full w-full object-contain"/></span>
          {!collapsed&&<span className="truncate font-mono text-xs font-semibold uppercase tracking-widest text-[var(--text-secondary)]">TGO DevStudio</span>}
        </div>

        <button
          onClick={() => {
            if (window.matchMedia("(max-width: 767px)").matches) setIsMobileOpen((open) => !open);
            else setIsCollapsed((prev) => !prev);
          }}
          aria-label={isMobileOpen ? "Close sidebar" : isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors ml-auto"
        >
          {isMobileOpen ? <ChevronLeft size={19} /> : isCollapsed ? <ChevronRight size={19} /> : <ChevronLeft size={19} />}
        </button>
      </div>

      <nav aria-label="Admin navigation" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 space-y-1">
        {!collapsed && <label className="tgo-admin-nav-search mb-3 flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2.5 text-[var(--text-muted)] focus-within:border-[#8f7ce0]/60"><Search size={16} className="shrink-0"/><input type="search" value={navQuery} onChange={(event) => setNavQuery(event.target.value)} placeholder="Find an admin page..." aria-label="Find an admin page" className="min-w-0 w-full bg-transparent text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"/>{navQuery && <button type="button" onClick={() => setNavQuery("")} aria-label="Clear navigation search" className="text-xs text-[#c5baf5]">Clear</button>}</label>}
        {collapsed ? (
          <div className="flex flex-col gap-2">
            {visibleGroups.map((group) => (
              <div key={group.title} className="flex flex-col items-center gap-1 border-b border-[var(--border-subtle)]/70 pb-2 last:border-0">
                {group.items.map((item) => {
                  const href = resolveNavHref(item);
                  const isActive = href === activeHref;
                  const Icon = item.icon;
                  return (
                    <Link key={item.hrefSuffix} href={href} aria-current={isActive ? "page" : undefined} onClick={() => setIsMobileOpen(false)} title={item.label} aria-label={`${group.title} — open ${item.label}`}
                      className={`group relative mx-auto mb-1 flex h-11 w-11 items-center justify-center rounded-xl transition-all duration-150 ${isActive ? "border border-[#8f7ce0]/35 bg-[#5947a5] text-white" : "text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[#c5baf5]"}`}>
                      <Icon size={19}/>
                      <span className="pointer-events-none absolute left-full z-[90] ml-3 hidden whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] shadow-xl group-hover:block group-focus-visible:block">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            ))}
          </div>
        ) : visibleGroups.map((group) => {
          return (
            <details key={group.title} open={group.title === "Website & Creative Studio" || group.items.some((item) => pathname === resolveNavHref(item) || pathname.startsWith(resolveNavHref(item) + "/"))} className="group/nav mb-2">
              <summary title={group.title} className="flex cursor-pointer list-none items-center justify-between rounded-lg px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:bg-[var(--surface-hover)]">
                <span>{group.title}</span><ChevronRight size={14} className="transition-transform group-open/nav:rotate-90"/>
              </summary>
              <div className="mt-1 space-y-1">
                {group.items.map((item) => {
                  const href = resolveNavHref(item);
                  const isActive = href === activeHref;
                  const Icon = item.icon;
                      return (
                    <Link key={item.hrefSuffix} href={href} aria-current={isActive ? "page" : undefined} onClick={() => setIsMobileOpen(false)} title={item.label}
                      className={`group relative flex items-center gap-3.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors duration-75 ${isActive ? "border border-[#8f7ce0]/35 bg-[#5947a5] text-white" : "text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"}`}>
                      <span className="relative flex-shrink-0 flex items-center justify-center"><Icon size={18} className={isActive ? "text-white" : "text-[var(--text-muted)]"}/>
                      </span>
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </details>
          );
        })}
        {visibleGroups.length === 0 && <p className="rounded-xl border border-dashed border-[var(--border-subtle)] px-3 py-5 text-center text-xs leading-5 text-[var(--text-muted)]">No admin pages match “{navQuery}”.</p>}
      </nav>

      <div className="tgo-admin-profile flex-shrink-0 border-t border-[var(--border-subtle)] p-4 bg-[var(--bg-surface-2)]/50">
        {!collapsed && (
          <div className="mb-3 px-1">
            <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
              {userName}
            </p>

            <p className="truncate text-xs text-[var(--text-muted)]">
              {userEmail}
            </p>

            <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-white/[.045] px-2.5 py-0.5 text-xs font-medium text-[var(--text-secondary)] border border-[var(--border-subtle)]">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {roleName}
            </div>
          </div>
        )}

        <button
          onClick={() => setLogoutConfirmOpen(true)}
          title="Log out"
          className="flex w-full items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm font-medium text-[var(--text-secondary)] hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/30 transition-all"
        >
          <LogOut size={18} className="flex-shrink-0 text-red-400" />
          {!collapsed && <span>Log out</span>}
        </button>
      </div>
      </aside>
      </div>
      <PlatformConfirmDialog open={logoutConfirmOpen} title="Log out of TGO DevStudio?" description="You will be signed out of the administration workspace on this device." confirmLabel="Log out" destructive busy={logoutBusy} onCancel={() => setLogoutConfirmOpen(false)} onConfirm={handleLogout}/>
    </>
  );
}
