import Link from "next/link";
import { ArrowRight, LayoutDashboard } from "lucide-react";
import AdminDepartmentHubSearch from "@/components/admin/AdminDepartmentHubSearch";
import type { LucideIcon } from "lucide-react";

export type AdminDepartmentHubItem = {
  label: string;
  description: string;
  hrefSuffix: string;
  icon: LucideIcon;
  founderOnly?: boolean;
  publicHref?: string;
};

export type AdminDepartmentHubSection = {
  title: string;
  description?: string;
  items: AdminDepartmentHubItem[];
};

export default function AdminDepartmentHub({
  basePath,
  title,
  eyebrow,
  description,
  sections,
  isFounder = false,
}: {
  basePath: string;
  title: string;
  eyebrow: string;
  description: string;
  sections: AdminDepartmentHubSection[];
  isFounder?: boolean;
}) {
  const visibleSections = sections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => !item.founderOnly || isFounder),
    }))
    .filter((section) => section.items.length > 0);

  const itemCount = visibleSections.reduce((total, section) => total + section.items.length, 0);

  return (
    <main className="tgo-department-hub mx-auto max-w-[1500px] space-y-10 pb-14">
      <header className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-8 sm:px-9 sm:py-10">
        <div className="relative flex flex-col justify-between gap-7 lg:flex-row lg:items-end">
          <div className="max-w-3xl">
            <p className="mb-4 inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.22em] text-[var(--text-muted)]">
              <span className="h-px w-7 bg-[var(--color-brand-violet-500,#8068df)]" />
              {eyebrow}
            </p>
            <h1 className="font-display text-3xl font-semibold tracking-[-.045em] text-[var(--text-primary)] sm:text-[2.6rem]">{title}</h1>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-[var(--text-secondary)] sm:text-[15px]">{description}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-2 text-xs font-medium text-[var(--text-muted)]">
              {itemCount} workspace {itemCount === 1 ? "destination" : "destinations"}
            </span>
            <Link href={`${basePath}/dashboard`} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--text-muted)] hover:bg-[var(--surface-hover)]">
              <LayoutDashboard size={15} /> Dashboard
            </Link>
          </div>
        </div>
      </header>

      <AdminDepartmentHubSearch title={title} itemCount={itemCount} />

      {visibleSections.map((section, sectionIndex) => (
        <section key={section.title} data-search-section className="space-y-4">
          <div className="flex items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-3">
            <div>
              <p className="mb-1 text-[9px] font-bold uppercase tracking-[.2em] text-[var(--text-muted)]">Workspace {String(sectionIndex + 1).padStart(2, "0")}</p>
              <h2 className="font-display text-lg font-semibold tracking-[-.025em] text-[var(--text-primary)]">{section.title}</h2>
              {section.description && <p className="mt-1.5 text-xs leading-5 text-[var(--text-muted)]">{section.description}</p>}
            </div>
            <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">{String(section.items.length).padStart(2, "0")} ITEMS</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {section.items.map((item, itemIndex) => {
              const Icon = item.icon;
              const href = item.publicHref && !isFounder ? item.publicHref : `${basePath}${item.hrefSuffix}`;
              return (
                <Link key={item.hrefSuffix} data-search-card data-search-text={[section.title, item.label, item.description, item.hrefSuffix].join(" ")} href={href} className="tgo-department-card group flex min-h-[142px] min-w-0 items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 transition-colors duration-200 sm:gap-4 sm:p-5 hover:border-[var(--text-muted)] hover:bg-[var(--bg-surface-2)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[var(--accent-primary)]">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] transition-colors group-hover:border-[var(--accent-primary)] group-hover:text-[var(--text-primary)]">
                    <Icon size={18} strokeWidth={1.7} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-3">
                      <span className="min-w-0 break-words font-display text-[14px] font-semibold tracking-[-.015em] text-[var(--text-primary)]">{item.label}</span>
                      <ArrowRight size={15} className="shrink-0 text-[var(--text-muted)] transition-transform duration-200 group-hover:translate-x-1" />
                    </span>
                    <span className="mt-2 block break-words text-xs leading-[1.7] text-[var(--text-secondary)]">{item.description}</span>
                    <span className="mt-4 block font-mono text-[9px] tracking-[.12em] text-[var(--text-muted)]">OPEN WORKSPACE · {String(itemIndex + 1).padStart(2, "0")}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </main>
  );
}
