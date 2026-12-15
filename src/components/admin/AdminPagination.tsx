import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";

interface AdminPaginationProps {
  currentPage: number;
  totalPages: number;
  buildHref: (page: number) => string;
}

export default function AdminPagination({ currentPage, totalPages, buildHref }: AdminPaginationProps) {
  if (totalPages <= 1) return null;

  const safeTotal = Math.max(1, Math.floor(totalPages));
  const safeCurrent = Math.min(safeTotal, Math.max(1, Math.floor(currentPage)));
  const previousDisabled = safeCurrent <= 1;
  const nextDisabled = safeCurrent >= safeTotal;

  return (
    <nav aria-label="Pagination" className="tgo-admin-pagination mt-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 sm:px-5">
      {previousDisabled ? (
        <span aria-disabled="true" className="inline-flex min-h-10 cursor-not-allowed items-center gap-2 rounded-lg border border-[var(--border-subtle)] px-3.5 text-xs font-semibold text-[var(--text-muted)] opacity-50">
          <ArrowLeft size={14} /> Previous
        </span>
      ) : (
        <Link rel="prev" href={buildHref(safeCurrent - 1)} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--text-muted)] hover:bg-[var(--surface-hover)]">
          <ArrowLeft size={14} /> Previous
        </Link>
      )}
      <div className="flex flex-col items-center gap-1">
        <span className="font-mono text-[11px] font-semibold tracking-[.1em] text-[var(--text-primary)]">PAGE {safeCurrent} <span className="text-[var(--text-muted)]">/ {safeTotal}</span></span>
        <span className="text-[10px] text-[var(--text-muted)]">Record navigation</span>
      </div>
      {nextDisabled ? (
        <span aria-disabled="true" className="inline-flex min-h-10 cursor-not-allowed items-center gap-2 rounded-lg border border-[var(--border-subtle)] px-3.5 text-xs font-semibold text-[var(--text-muted)] opacity-50">
          Next <ArrowRight size={14} />
        </span>
      ) : (
        <Link rel="next" href={buildHref(safeCurrent + 1)} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--text-muted)] hover:bg-[var(--surface-hover)]">
          Next <ArrowRight size={14} />
        </Link>
      )}
    </nav>
  );
}
