"use client";

import { useState } from "react";
import { Search, X } from "lucide-react";

export default function AdminDepartmentHubSearch({
  title,
  itemCount,
}: {
  title: string;
  itemCount: number;
}) {
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState(itemCount);

  function applyFilter(value: string) {
    setQuery(value);
    const root = document.querySelector<HTMLElement>("main.tgo-department-hub");
    if (!root) return;

    const normalized = value.trim().toLocaleLowerCase();
    const cards = Array.from(root.querySelectorAll<HTMLElement>("[data-search-card]"));
    let count = 0;

    cards.forEach((card) => {
      const text = (card.dataset.searchText || "").toLocaleLowerCase();
      const visible = !normalized || text.includes(normalized);
      card.hidden = !visible;
      if (visible) count += 1;
    });

    root.querySelectorAll<HTMLElement>("[data-search-section]").forEach((section) => {
      section.hidden = !Array.from(section.querySelectorAll<HTMLElement>("[data-search-card]"))
        .some((card) => !card.hidden);
    });

    setMatches(count);
  }

  return (
    <div className="tgo-admin-department-hub-search w-full min-w-0 space-y-3">
      <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
        <label className="flex min-h-11 w-full min-w-0 flex-1 items-center gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-[var(--text-muted)] focus-within:border-[var(--accent-primary)]">
          <Search size={16} className="shrink-0" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => applyFilter(event.target.value)}
            placeholder={`Find a workspace…` }
            aria-label={`Search ${title} workspaces`}
            className="w-full min-w-0 flex-1 bg-transparent py-2 text-sm text-ellipsis text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
          />
          {query && (
            <button
              type="button"
              onClick={() => applyFilter("")}
              aria-label="Clear workspace search"
              className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-primary)]"
            >
              <X size={14} />
            </button>
          )}
        </label>
        <p className="shrink-0 px-1 text-[11px] font-medium text-[var(--text-muted)]" aria-live="polite">
          {matches} of {itemCount} {itemCount === 1 ? "workspace" : "workspaces"}
        </p>
      </div>
      {matches === 0 && (
        <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-8 text-center">
          <p className="text-sm font-semibold text-[var(--text-primary)]">No matching workspaces</p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">Try another term or clear the search to see every workspace available to your role.</p>
          <button type="button" onClick={() => applyFilter("")} className="mt-3 rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]">Clear search</button>
        </div>
      )}
    </div>
  );
}
