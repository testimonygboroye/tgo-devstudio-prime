import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth/serverSession";
import { getAdminBasePath } from "@/lib/adminPath";
import Link from "next/link";
import AnalyticsClient from "./AnalyticsClient";

export default async function AnalyticsPage() {
  const session = await getServerSession();
  if (!session) redirect(`${getAdminBasePath()}/login`);
  if (!session.role.isFounderRole && !session.role.featurePermissions?.includes("founder.analytics.view")) {
    redirect(`${getAdminBasePath()}/dashboard`);
  }

  const permissions = session.role.featurePermissions || [];
  const canRollover = session.role.isFounderRole || permissions.includes("founder.analytics.rollover");
  const canArchive = session.role.isFounderRole || permissions.includes("founder.analytics.archive");
  const canOperations = session.role.isFounderRole || ["founder.operations.manage", "founder.analytics.rollover", "founder.website.access.manage", "founder.website.access.schedule", "founder.accounts.delete"].some((permission) => permissions.includes(permission));
  const canWebsiteAccess = session.role.isFounderRole || permissions.includes("founder.website.access.manage") || permissions.includes("founder.website.access.schedule");
  const canManageAccounts = session.role.isFounderRole || permissions.includes("founder.accounts.delete");

  return (
    <main className="mx-auto max-w-[1440px] space-y-6 pb-10">
      <header className="admin-page-header">
        <p className="admin-eyebrow">Intelligence · Platform-wide reporting</p>
        <h1 className="admin-page-title mt-3">Visitor analytics</h1>
        <p className="admin-page-description mt-3">
          Overall analytics combines the public website, client portal and admin portal. Filter to any one of the three surfaces; client workspaces roll into Client and admin workforce activity rolls into Admin. Defaults to a rolling 30-day UTC report.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          {canRollover && <Link href={`${getAdminBasePath()}/analytics/data-management`} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]">Analytics Rollover →</Link>}
          {canArchive && <Link href={`${getAdminBasePath()}/analytics/archives`} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]">Analytics Archive →</Link>}
          <Link href={`${getAdminBasePath()}/analytics/conversions`} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]">Open Conversion Insights →</Link>
          {canOperations && <Link href={`${getAdminBasePath()}/founder-operations`} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]">Scheduled Operations →</Link>}
          {canWebsiteAccess && <Link href={`${getAdminBasePath()}/website-access`} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]">Website Access →</Link>}
          {canManageAccounts && <Link href={`${getAdminBasePath()}/account-management`} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]">Account Management →</Link>}
        </div>
      </header>
      <section className="admin-panel p-4 sm:p-6"><AnalyticsClient /></section>
    </main>
  );
}
