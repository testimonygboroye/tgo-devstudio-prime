"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import HelpSearchPopup from "@/components/shared/HelpSearchPopup";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { NotificationBell } from "@/components/shared/NotificationCentre";
import PushSubscriptionSync from "@/components/shared/PushSubscriptionSync";

const SECTION_LABELS: Record<string, string> = {
  dashboard: "Dashboard", platform: "Founder Control Centre", security: "Security & 2FA",
  invites: "Invitations", users: "Users & access", roles: "Roles & permissions",
  "audit-log": "Audit log", analytics: "Visitor analytics", messages: "Messages",
  "home-settings": "Homepage settings", availability: "Availability", media: "Media library",
  "case-studies": "Case studies", services: "Services", process: "Our process", team: "Team",
  blog: "Editorial & blog", careers: "Careers", applications: "Applications", contact: "Contact",
  newsletter: "Newsletter", "faq-items": "Frequently asked questions", reviews: "Reviews & feedback",
  pages: "Site pages", help: "Help & guide", "help-articles": "Help articles",
  "book-a-call": "Consultation settings", "stack-items": "Technology stack", settings: "Settings",
  "ai-workforce": "AI workforce", "growth-marketing": "Growth & marketing",
  "sales-client-relations": "Sales & client relations", communications: "Communications",
  "people-operations": "People & operations", finance: "Finance & payments",
  integrations: "Integration centre", prelaunch: "Prelaunch control", "content-studio": "Content studio",
  "commercial-catalogue": "Commercial catalogue", seo: "Search visibility", support: "Support",
  workforce: "Workforce", clients: "Clients", businesses: "Business ecosystem",
  "executive-intelligence": "Executive intelligence", "privacy-requests": "Privacy requests",
  operations: "Operations", workspaces: "Workspaces", "public-pages": "Public pages",
  "media-collections": "Media collections", engagement: "Engagement",
};

const SETTINGS_SUBPAGE_LABELS: Record<string, string> = {
  theme: "Theme settings", language: "Language settings", languages: "Language settings",
  notifications: "Notification settings",
};

function titleCaseSegment(value: string) {
  return value.replace(/[-_]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function AdminTopBar() {
  const [logoUrl, setLogoUrl] = useState("/logo.png");
  const [logoAlt, setLogoAlt] = useState("TGO DevStudio logo");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/public-site-settings", { cache: "no-store", signal: controller.signal })
      .then(async (response) => response.ok ? response.json() : null)
      .then((data) => {
        if (data?.settings?.logoUrl && !controller.signal.aborted) setLogoUrl(data.settings.logoUrl);
        if (data?.settings?.logoAlt && !controller.signal.aborted) setLogoAlt(data.settings.logoAlt);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);
  const pathname = usePathname();
  const router = useRouter();
  const segments = pathname.split("/").filter(Boolean);
  const adminIndex = segments.findIndex((segment) => ["admin", "control-panel", "studio-admin"].includes(segment));
  const adminSegments = adminIndex >= 0 ? segments.slice(adminIndex + 1) : segments.slice(1);
  const adminRoot = "/" + segments.slice(0, adminIndex >= 0 ? adminIndex + 1 : 1).join("/");
  const sectionKey = adminSegments[0] ?? "";
  const subpageKey = adminSegments[1] ?? "";
  const sectionLabel = SECTION_LABELS[sectionKey] || (sectionKey ? titleCaseSegment(sectionKey) : "Dashboard");
  const subpageLabel = sectionKey === "settings"
    ? SETTINGS_SUBPAGE_LABELS[subpageKey]
    : subpageKey && !/^\[[^\]]+\]$/.test(subpageKey) ? titleCaseSegment(subpageKey) : undefined;
  const heading = subpageLabel || sectionLabel;
  const crumbs = ["TGO DevStudio", sectionLabel, subpageLabel].filter(Boolean);

  return (
    <header className="tgo-admin-topbar sticky top-0 z-40 -mx-4 -mt-6 mb-8 flex flex-col gap-4 border-b border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 pb-5 pt-6 sm:-mx-6 sm:px-6 md:-mx-10 md:px-10 sm:flex-row sm:items-center sm:justify-between">
      <PushSubscriptionSync />
      <div className="flex min-w-0 items-center gap-3">
        <img src={logoUrl} alt={logoAlt} width={42} height={42} className="h-10 w-10 shrink-0 rounded-lg object-contain" />
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5">
            {crumbs.map((crumb, index) => (
              <span key={`${crumb}-${index}`} className="inline-flex items-center gap-1.5">
                {index > 0 && <ChevronRight size={11} aria-hidden="true" className="text-[var(--text-muted)]" />}
                <span className={index === crumbs.length - 1 ? "text-[var(--text-secondary)]" : "text-[var(--text-muted)]"}>{crumb}</span>
              </span>
            ))}
          </nav>
          <p aria-label="Current workspace section" className="tgo-admin-context-title mt-2 font-display text-2xl font-semibold tracking-[-.04em] text-[var(--text-primary)]">{heading}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2.5">
        <NotificationBell href={adminRoot + "/notifications"} className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]" />
        <button type="button" aria-label="Go back" onClick={() => { if (window.history.length > 1) router.back(); else router.push(adminRoot + "/dashboard"); }} className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]">
          <ArrowLeft size={17} />
        </button>
        <HelpSearchPopup />
      </div>
    </header>
  );
}
