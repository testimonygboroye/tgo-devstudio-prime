import SettingsNavigation from "@/components/settings/SettingsNavigation";
import ScrollNavigationSettings from "@/components/settings/ScrollNavigationSettings";
import InstallPortalApp from "@/components/shared/InstallPortalApp";
import { getAdminBasePath } from "@/lib/adminPath";
import { MonitorCog, Smartphone, SlidersHorizontal } from "lucide-react";

const portalSettings = [
  { portal: "public" as const, title: "Public website", description: "Manage the page-navigation motion on the public-facing TGO DevStudio website.", index: "01" },
  { portal: "admin" as const, title: "Admin portal", description: "Configure navigation behaviour across the Founder Control Centre and administration workspace.", index: "02" },
  { portal: "client" as const, title: "Client portal", description: "Set the navigation experience throughout the client workspace.", index: "03" },
  { portal: "workforce" as const, title: "Workforce portal", description: "Set the navigation experience throughout the workforce workspace.", index: "04" },
];

export default function AdminSettingsPage() {
  const basePath = getAdminBasePath();
  return (
    <div className="tgo-admin-settings space-y-9 pb-10">
      <header className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-7 sm:px-8">
        <p className="mb-3 text-[10px] font-bold uppercase tracking-[.2em] text-[var(--text-muted)]">Workspace configuration</p>
        <h1 className="font-display text-3xl font-semibold tracking-[-.045em] text-[var(--text-primary)] sm:text-4xl">Settings & preferences</h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--text-secondary)]">Configure your admin workspace, installable experience and centrally managed portal behaviour.</p>
      </header>

      <section className="flex flex-col justify-between gap-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="flex items-start gap-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)]"><Smartphone size={19} strokeWidth={1.7} /></span>
          <div>
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">Admin portal application</h2>
            <p className="mt-1 max-w-xl text-xs leading-6 text-[var(--text-secondary)]">Install this workspace as a separate app on the current device for a focused, app-like experience.</p>
          </div>
        </div>
        <InstallPortalApp label="Install Admin Portal" />
      </section>

      <section className="space-y-5" aria-labelledby="portal-experience-heading">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <p className="mb-2 inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.18em] text-[var(--text-muted)]"><MonitorCog size={13} /> Platform experience</p>
            <h2 id="portal-experience-heading" className="font-display text-xl font-semibold tracking-[-.03em] text-[var(--text-primary)]">Portal motion controls</h2>
            <p className="mt-2 max-w-3xl text-xs leading-6 text-[var(--text-secondary)]">Set independent animation durations for Back to Top and Go to Bottom. Each portal has its own settings, managed centrally and applied across eligible pages.</p>
          </div>
          <span className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[10px] font-semibold uppercase tracking-[.12em] text-[var(--text-muted)]"><SlidersHorizontal size={13} /> 4 portal profiles</span>
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          {portalSettings.map((item) => (
            <div key={item.portal} className="space-y-2">
              <p className="px-1 font-mono text-[9px] font-semibold tracking-[.16em] text-[var(--text-muted)]">PORTAL PROFILE · {item.index}</p>
              <ScrollNavigationSettings portal={item.portal} title={item.title} description={item.description} />
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4" aria-label="Additional settings">
        <div className="border-b border-[var(--border-subtle)] pb-3">
          <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[var(--text-muted)]">Personal preferences</p>
          <h2 className="mt-1 font-display text-lg font-semibold text-[var(--text-primary)]">Workspace settings</h2>
        </div>
        <SettingsNavigation basePath={`${basePath}/settings`} includeNotifications />
      </section>
    </div>
  );
}
