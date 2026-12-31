import { getServerSession } from "@/lib/auth/serverSession";
import { connectToDatabase } from "@/lib/db";
import Role from "@/models/Role";
import { Shield, UserCheck, Key, BarChart3, ArrowUpRight, Layers, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { getAdminBasePath } from "@/lib/adminPath";
import { redirect } from "next/navigation";

const shortcuts = [
  { href: "/blog", title: "Content studio", description: "Manage editorial content, case studies, services, team profiles and FAQs.", icon: Layers, index: "01" },
  { href: "/users", title: "People & access", description: "Manage platform administrators, roles, invitations and onboarding.", icon: UserCheck, index: "02" },
  { href: "/messages", title: "Communications", description: "Review enquiries, support conversations, applications and messages.", icon: Shield, index: "03" },
  { href: "/audit-log", title: "Governance & audit", description: "Review security events, administrative activity and platform records.", icon: BarChart3, index: "04" },
];

export default async function AdminDashboardPage() {
  const session = await getServerSession();
  if (!session) redirect(`${getAdminBasePath()}/login`);

  const canManageRoles = session.role.canManageRoles;
  const basePath = getAdminBasePath();
  if (canManageRoles) await connectToDatabase();
  const roles = canManageRoles ? await Role.find().sort({ createdAt: 1 }).lean() : [];
  const currentRoleId = session.role._id?.toString();

  return (
    <div className="tgo-admin-dashboard space-y-6 pb-10 sm:space-y-8">
      <section className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-8 lg:p-9">
        <div className="relative flex flex-col justify-between gap-8 xl:flex-row xl:items-end">
          <div className="max-w-3xl">
            <p className="mb-4 inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.2em] text-[var(--text-muted)]">
              <span className="h-px w-7 bg-[var(--accent-primary)]" /> Founder workspace · Secure administration
            </p>
            <h1 className="font-display text-3xl font-semibold tracking-[-.05em] text-[var(--text-primary)] sm:text-4xl lg:text-[2.8rem]">
              Welcome back, <span className="text-[var(--accent-primary)]">{session.user.name}</span>
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-[var(--text-secondary)]">
              Your workspace is active under <span className="font-semibold text-[var(--text-primary)]">{session.role.name}</span>. Manage the systems, people and content that power TGO DevStudio.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[var(--border-subtle)] pt-4 text-[11px] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Authenticated session</span>
              <span className="truncate">{session.user.email}</span>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2.5">
            <Link href={`${basePath}/analytics`} className="btn-premium-primary inline-flex min-h-11 items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold text-white">
              <BarChart3 size={15} /> View analytics <ArrowUpRight size={14} />
            </Link>
            <Link href={`${basePath}/security`} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]">
              <Key size={15} /> Security & 2FA
            </Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="admin-shortcuts-title" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <div>
            <p className="text-[9px] font-bold uppercase tracking-[.2em] text-[var(--text-muted)]">Workspace navigation</p>
            <h2 id="admin-shortcuts-title" className="mt-1 font-display text-xl font-semibold tracking-[-.03em] text-[var(--text-primary)]">Your key destinations</h2>
          </div>
          <span className="font-mono text-[10px] text-[var(--text-muted)]">QUICK ACCESS · 04</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-4">
          {shortcuts.map(({ href, title, description, icon: Icon, index }) => (
            <Link key={href} href={`${basePath}${href}`} className="group flex min-h-[170px] flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 transition-colors hover:border-[var(--text-muted)] hover:bg-[var(--bg-surface-2)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[var(--accent-primary)]">
              <div className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] transition-colors group-hover:text-[var(--text-primary)]"><Icon size={18} strokeWidth={1.7} /></span>
                <span className="font-mono text-[10px] tracking-[.12em] text-[var(--text-muted)]">{index}</span>
              </div>
              <span className="mt-5 flex items-center justify-between gap-2 font-display text-[14px] font-semibold text-[var(--text-primary)]">
                {title}<ArrowUpRight size={15} className="text-[var(--text-muted)] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </span>
              <span className="mt-2 text-xs leading-6 text-[var(--text-secondary)]">{description}</span>
            </Link>
          ))}
        </div>
      </section>

      <section aria-labelledby="role-matrix-title" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <div>
            <p className="text-[9px] font-bold uppercase tracking-[.2em] text-[var(--text-muted)]">Access governance</p>
            <h2 id="role-matrix-title" className="mt-1 inline-flex items-center gap-2 font-display text-xl font-semibold tracking-[-.03em] text-[var(--text-primary)]"><LockKeyhole size={17} /> Role & permissions</h2>
          </div>
          {canManageRoles && <Link href={`${basePath}/roles`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]">Manage roles <ArrowUpRight size={14} /></Link>}
        </div>
        {canManageRoles ? (
          roles.length ? (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {roles.map((role) => {
                const isCurrentUserRole = role._id.toString() === currentRoleId;
                return (
                  <article key={role._id.toString()} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">{role.name}</h3>
                        <p className="mt-1 text-[10px] text-[var(--text-muted)]">Hierarchy level {role.hierarchyLevel}</p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {isCurrentUserRole && <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 py-1 text-[10px] font-semibold text-[var(--text-primary)]">Your role</span>}
                        {role.isFounderRole && <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 py-1 text-[10px] font-semibold text-[var(--text-secondary)]">Founder</span>}
                      </div>
                    </div>
                    <div className="mt-5 grid grid-cols-3 gap-3 border-t border-[var(--border-subtle)] pt-4">
                      {[
                        ["Manage roles", role.canManageRoles],
                        ["Manage users", role.canManageUsers],
                        ["Requires 2FA", role.requiresTwoFactor],
                      ].map(([label, enabled]) => (
                        <div key={String(label)} className="min-w-0">
                          <span className="block text-[9px] font-bold uppercase tracking-[.12em] text-[var(--text-muted)]">{label}</span>
                          <span className={`mt-1 block text-xs font-semibold ${enabled ? "text-emerald-500" : "text-[var(--text-muted)]"}`}>{enabled ? "Enabled" : "Not enabled"}</span>
                        </div>
                      ))}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-8 text-center">
              <p className="text-sm font-semibold text-[var(--text-primary)]">No roles are available</p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">Create a role to begin configuring delegated access.</p>
            </div>
          )
        ) : (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <p className="font-display text-sm font-semibold text-[var(--text-primary)]">Your assigned role: {session.role.name}</p>
            <p className="mt-1 text-xs leading-6 text-[var(--text-secondary)]">Role configuration and access governance are restricted to authorised administrators.</p>
          </div>
        )}
      </section>
    </div>
  );
}
