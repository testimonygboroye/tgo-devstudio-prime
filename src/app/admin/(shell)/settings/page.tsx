import SettingsNavigation from "@/components/settings/SettingsNavigation";
import InstallPortalApp from "@/components/shared/InstallPortalApp";
import { getAdminBasePath } from "@/lib/adminPath";

export default function AdminSettingsPage() {
  const basePath = getAdminBasePath();
  return (
    <div className="space-y-6">
      <header>
        <p className="font-mono text-xs uppercase tracking-widest text-neutral-400">Administration</p>
        <h1 className="mt-1 text-3xl font-bold brand-gradient-text">Admin Settings</h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">Manage your admin preferences and notification settings.</p>
      </header>

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div>
          <h2 className="font-semibold text-[var(--text-primary)]">Admin portal app</h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">Install the admin workspace as a separate app on this device.</p>
        </div>
        <InstallPortalApp label="Install Admin Portal" />
      </section>

      <SettingsNavigation basePath={`${basePath}/settings`} includeNotifications />
    </div>
  );
}
