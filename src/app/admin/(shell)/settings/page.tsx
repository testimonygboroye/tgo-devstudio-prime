import SettingsNavigation from "@/components/settings/SettingsNavigation";
import ScrollNavigationSettings from "@/components/settings/ScrollNavigationSettings";
import InstallPortalApp from "@/components/shared/InstallPortalApp";
import { getAdminBasePath } from "@/lib/adminPath";

const portalSettings = [
  { portal: "public" as const, title: "Public website", description: "Control the floating scroll navigation on the public-facing TGO DevStudio website." },
  { portal: "admin" as const, title: "Admin portal", description: "Control the scroll navigation speed throughout the Founder Control Centre and admin workspace." },
  { portal: "client" as const, title: "Client portal", description: "Control the scroll navigation speed throughout the client experience." },
  { portal: "workforce" as const, title: "Workforce portal", description: "Control the scroll navigation speed throughout the workforce workspace." },
];

export default function AdminSettingsPage() {
  const basePath = getAdminBasePath();
  return (
    <div className="space-y-7">
      <header>
        <p className="font-mono text-xs uppercase tracking-widest text-neutral-400">Administration</p>
        <h1 className="mt-1 text-3xl font-bold brand-gradient-text">Admin Settings</h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">Manage your admin preferences, notification settings, portal experience and platform-wide controls.</p>
      </header>

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div>
          <h2 className="font-semibold text-[var(--text-primary)]">Admin portal app</h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">Install the admin workspace as a separate app on this device.</p>
        </div>
        <InstallPortalApp label="Install Admin Portal" />
      </section>

      <section className="space-y-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.16em] text-cyan-400">Platform experience</p>
          <h2 className="mt-1 text-xl font-bold text-[var(--text-primary)]">Scroll navigation controls</h2>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-[var(--text-secondary)]">Set independent animation speeds for Back to Top and Go to Bottom on each portal. These are centrally managed founder settings and apply site-wide to every eligible page in the selected portal.</p>
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          {portalSettings.map((item) => (
            <ScrollNavigationSettings key={item.portal} portal={item.portal} title={item.title} description={item.description} />
          ))}
        </div>
      </section>

      <SettingsNavigation basePath={`${basePath}/settings`} includeNotifications />
    </div>
  );
}
