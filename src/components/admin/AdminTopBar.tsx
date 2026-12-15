"use client";

import { usePathname } from "next/navigation";
import HelpSearchPopup from "@/components/shared/HelpSearchPopup";
import { ArrowLeft } from "lucide-react";
import { NotificationBell } from "@/components/shared/NotificationCentre";
import { useRouter } from "next/navigation";

const SECTION_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  platform: "Founder Control Centre",
  security: "Security & 2FA",
  invites: "Invites",
  users: "Users & Roles",
  roles: "Manage Roles",
  "audit-log": "Audit Log",
  analytics: "Visitor Analytics",
  messages: "Messages",
  "home-settings": "Homepage Settings",
  availability: "Availability Status",
  media: "Media Library",
  "case-studies": "Case Studies",
  services: "Services",
  process: "Process",
  team: "Team",
  blog: "Blog",
  careers: "Careers",
  applications: "Applications",
  contact: "Contact",
  newsletter: "Newsletter",
  "faq-items": "FAQ",
  reviews: "Reviews & Feedback",
  pages: "Site Pages",
  help: "Help & Guide",
  "help-articles": "Manage Articles",
  "book-a-call": "Book a Call Settings",
  "stack-items": "Stack Items",
  settings: "Settings",
  "ai-workforce": "AI Workforce",
  "growth-marketing": "Growth & Marketing",
  growth: "Growth Operations",
  seo: "SEO",
  engagement: "Engagement",
  communications: "Communications",
  "sales-client-relations": "Sales & Client Relations",
  "client-enquiries": "Client Enquiries",
  commercial: "Commercial Pipeline",
  "commercial-catalogue": "Commercial Catalogue",
  finance: "Finance & Payments",
  integrations: "Integration Centre",
  workforce: "Workforce",
  "people-operations": "People Operations",
  operations: "Business Operations",
  workspaces: "Workspaces",
  businesses: "Business Ecosystem",
  "business-roles": "Business Roles",
  "executive-intelligence": "Executive Intelligence",
  "content-studio": "Content Studio",
  "public-pages": "Public Pages",
  "site-settings": "Site Settings",
  "homepage-media": "Homepage Media",
  "media-collections": "Media Collections",
  "privacy-requests": "Privacy Requests",
  "security-administration": "Security Administration",
  prelaunch: "Prelaunch Control",
  "operations/payroll": "Payroll",
  "operations/training": "Training",
  "operations/documents": "Documents",
};

const SETTINGS_SUBPAGE_LABELS: Record<string, string> = {
  theme: "Theme Settings",
  language: "Language Settings",
  languages: "Language Settings",
  notifications: "Notification Settings",
};

export default function AdminTopBar() {
  const pathname = usePathname();
  const router = useRouter();
  const segments = pathname.split("/").filter(Boolean);

  // Supports both /admin/... and a configured custom admin base path.
  const adminIndex = segments.findIndex(
    (segment) =>
      segment === "admin" ||
      segment === "control-panel" ||
      segment === "studio-admin"
  );

  const adminSegments =
    adminIndex >= 0 ? segments.slice(adminIndex + 1) : segments.slice(1);
  const adminRoot = "/" + segments.slice(0, adminIndex >= 0 ? adminIndex + 1 : 1).join("/");

  const sectionKey = adminSegments[0] ?? "";
  const subpageKey = adminSegments[1] ?? "";
  const isDynamicRecordId = /^[a-f0-9]{24}$/i.test(subpageKey);
  const humanize = (value: string) => value.split("-").filter(Boolean).map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
  const sectionLabel = sectionKey === "settings"
    ? "Settings"
    : SECTION_LABELS[sectionKey] ?? humanize(sectionKey);
  const subpageLabel = sectionKey === "settings"
    ? SETTINGS_SUBPAGE_LABELS[subpageKey]
    : (adminSegments[1] && !isDynamicRecordId ? humanize(adminSegments[1]) : undefined);
  const breadcrumb = ["TGO Studio Admin", sectionLabel, subpageLabel].filter(Boolean).join(" / ");

  return (
    <div data-tgo-admin-topbar className="mb-8 flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <div className="min-w-0">
          <p className="font-mono text-xs uppercase tracking-widest text-[var(--text-muted)]">{breadcrumb}</p>
          <p className="mt-1 text-xs font-medium text-[var(--text-secondary)]">Workspace controls and platform operations</p>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <NotificationBell href={adminRoot + "/notifications"} className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]" />
        <button type="button" aria-label="Go back" onClick={() => { if (window.history.length > 1) router.back(); else router.push(adminRoot + "/dashboard"); }} className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]">
          <ArrowLeft size={20} />
        </button>
        <HelpSearchPopup />
      </div>
    </div>
  );
}
