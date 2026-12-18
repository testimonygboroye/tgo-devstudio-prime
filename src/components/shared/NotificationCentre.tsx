"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Bell,
  CheckCheck,
  CircleCheck,
  ExternalLink,
  Inbox,
  RefreshCw,
  Search,
  SlidersHorizontal,
} from "lucide-react";

type Notice = {
  id: string;
  category: string;
  title: string;
  body: string;
  href: string | null;
  actionLabel: string;
  priority: string;
  requiresAction: boolean;
  status: string;
  readAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
};

type CategoryCount = {
  category: string;
  total: number;
  unread: number;
  read: number;
  actionRequired: number;
  resolved: number;
  badgeCount: number;
};

type Result = {
  notifications: Notice[];
  unreadCount: number;
  readCount: number;
  actionRequiredCount: number;
  resolvedCount: number;
  badgeCount: number;
  totalCount: number;
  filteredCount: number;
  categoryCounts: CategoryCount[];
  hasMore: boolean;
  nextCursor: string | null;
};

const EMPTY_RESULT: Result = {
  notifications: [],
  unreadCount: 0,
  readCount: 0,
  actionRequiredCount: 0,
  resolvedCount: 0,
  badgeCount: 0,
  totalCount: 0,
  filteredCount: 0,
  categoryCounts: [],
  hasMore: false,
  nextCursor: null,
};

const FILTERS = [
  { id: "all", label: "All activity", countKey: "totalCount" },
  { id: "unread", label: "Unread", countKey: "unreadCount" },
  { id: "read", label: "Read", countKey: "readCount" },
  { id: "action", label: "Needs action", countKey: "actionRequiredCount" },
  { id: "resolved", label: "Resolved", countKey: "resolvedCount" },
];

function categoryLabel(category: string) {
  const namedCategories: Record<string, string> = {
    "ai-task-completed": "AI automation completed",
    "ai-task-failed": "AI automation needs attention",
    "ai-approval": "AI work awaiting approval",
    "ai-provider-failure": "AI provider issues",
    "team-message": "Team member messages",
    "team-messages": "Team member messages",
    "workforce-message": "Team member messages",
    "internal-message": "Internal team messages",
    workforce: "Workforce activity",
  };
  if (namedCategories[category.toLowerCase()]) return namedCategories[category.toLowerCase()];
  const acronyms: Record<string, string> = {
    ai: "AI", api: "API", seo: "SEO", sms: "SMS", pwa: "PWA", two: "2",
    whatsapp: "WhatsApp", paystack: "Paystack", push: "Push", "2fa": "2FA",
  };
  const words = category
    .replace(/[._-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  return words.length
    ? words.map((word) => acronyms[word.toLowerCase()] || word.charAt(0).toUpperCase() + word.slice(1)).join(" ")
    : "Other activity";
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : new Intl.DateTimeFormat("en-NG", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

export function NotificationBell({
  href,
  className,
}: {
  href: string;
  className?: string;
}) {
  const [count, setCount] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/platform/notifications?summary=1", {
        cache: "no-store",
      });
      if (response.ok) {
        const result = await response.json();
        setCount(Number(result.badgeCount ?? result.unreadCount ?? 0));
      }
    } catch {
      // Keep the last known badge value during temporary network failures.
    }
  }, []);

  useEffect(() => {
    const onNotificationsUpdated = () => void refresh();
    window.addEventListener("tgo:notifications-updated", onNotificationsUpdated);
    const timer = setTimeout(() => void refresh(), 0);
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 30000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", refresh);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("tgo:notifications-updated", onNotificationsUpdated);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  return (
    <Link
      href={href}
      aria-label={count > 0 ? `Notifications, ${count} need attention` : "Notifications"}
      title="Notifications"
      className={
        className ||
        "fixed right-4 top-4 z-[120] flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xl"
      }
    >
      <Bell size={19} />
      {count > 0 && (
        <span className="absolute -right-1 -top-1 flex min-h-5 min-w-5 items-center justify-center rounded-full border-2 border-[var(--bg-surface)] bg-rose-600 px-1 text-[10px] font-bold text-white">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}

export default function NotificationCentre({ homeHref }: { homeHref: string }) {
  const [data, setData] = useState<Result>(EMPTY_RESULT);
  const [state, setState] = useState("all");
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const requestSequence = useRef(0);
  const activeRequest = useRef<AbortController | null>(null);
  const loadedHistoryRef = useRef(false);

  const load = useCallback(async (cursor?: string, append = false) => {
    loadedHistoryRef.current = append;
    const requestId = ++requestSequence.current;
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    setRefreshing(true);
    try {
      const params = new URLSearchParams({ limit: "100", state });
      if (category !== "all") params.set("category", category);
      if (cursor) params.set("cursor", cursor);
      const response = await fetch("/api/platform/notifications?" + params.toString(), {
        cache: "no-store",
        signal: controller.signal,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load notifications.");
      if (requestId !== requestSequence.current) return;
      setData((current) => {
        const incoming = Array.isArray(result.notifications) ? result.notifications : [];
        const notifications = append
          ? [...current.notifications, ...incoming.filter((item: Notice) => !current.notifications.some((existing) => existing.id === item.id))]
          : incoming;
        return {
          ...EMPTY_RESULT,
          ...result,
          notifications,
          categoryCounts: Array.isArray(result.categoryCounts) ? result.categoryCounts : [],
        };
      });
      setError("");
    } catch (cause) {
      if (controller.signal.aborted || requestId !== requestSequence.current) return;
      if (append) loadedHistoryRef.current = false;
      setError(cause instanceof Error ? cause.message : "Could not load notifications.");
    } finally {
      if (requestId === requestSequence.current) {
        setRefreshing(false);
        activeRequest.current = null;
      }
    }
  }, [state, category]);

  const refreshSummary = useCallback(async () => {
    try {
      const params = new URLSearchParams({ limit: "1", state });
      if (category !== "all") params.set("category", category);
      const response = await fetch("/api/platform/notifications?" + params.toString(), { cache: "no-store" });
      if (!response.ok) return;
      const result = await response.json();
      setData((current) => ({
        ...current,
        unreadCount: Number(result.unreadCount || 0),
        readCount: Number(result.readCount || 0),
        actionRequiredCount: Number(result.actionRequiredCount || 0),
        resolvedCount: Number(result.resolvedCount || 0),
        badgeCount: Number(result.badgeCount || 0),
        totalCount: Number(result.totalCount || 0),
        filteredCount: Number(result.filteredCount || 0),
        categoryCounts: Array.isArray(result.categoryCounts) ? result.categoryCounts : current.categoryCounts,
      }));
    } catch {
      // Keep the last known summary while the connection is unavailable.
    }
  }, [state, category]);

  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      loadedHistoryRef.current = false;
      void load();
    }, 0);
    const refreshFirstPage = () => {
      if (document.visibilityState !== "visible") return;
      if (loadedHistoryRef.current) void refreshSummary();
      else void load();
    };
    const interval = setInterval(refreshFirstPage, 45000);
    const onVisible = refreshFirstPage;
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(initialTimer);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      activeRequest.current?.abort();
      activeRequest.current = null;
    };
  }, [load, refreshSummary]);

  async function update(id: string | null, action: string, ids?: string[]) {
    try {
      const response = await fetch("/api/platform/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(id ? { id, action } : ids?.length ? { ids, action } : action === "unread" ? { markAllUnread: true } : { markAllRead: true }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Update failed.");
      window.dispatchEvent(new Event("tgo:notifications-updated"));
      setSelectedIds([]);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Update failed.");
    }
  }

  const visibleNotifications = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return data.notifications;
    return data.notifications.filter((notice) =>
      [notice.title, notice.body, categoryLabel(notice.category)]
        .some((value) => value.toLowerCase().includes(normalized)),
    );
  }, [data.notifications, query]);

  return (
    <main className="tgo-notification-centre mx-auto min-h-screen w-full max-w-7xl px-4 pb-20 pt-4 sm:px-6 lg:px-8">
      <header className="mb-7 flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[.18em] text-[#b9adef]">
            Activity and operational intelligence
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl">
            Notification centre
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">
            Every notification is organised by its activity type. Reading an item does not
            complete an outstanding task; action-required notifications remain active until resolved.
          </p>
          <p className="mt-2 text-xs text-[var(--text-muted)]">
            Refreshes quietly while this page is active.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            disabled={refreshing}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[#8f7ce0]/40 disabled:opacity-60"
          >
            <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
            Refresh
          </button>
          <Link
            href={homeHref}
            className="inline-flex min-h-10 items-center rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
          >
            Back to workspace
          </Link>
        </div>
      </header>

      <section aria-label="Notification overview" className="mb-7 grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-6">
        <article className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--text-muted)]">Total notifications</p>
          <p className="mt-2 text-3xl font-bold text-[var(--text-primary)]">{data.totalCount}</p>
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">All active activity records</p>
        </article>
        <article className="rounded-2xl border border-rose-400/20 bg-rose-400/[.04] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--text-muted)]">Unread</p>
          <p className="mt-2 text-3xl font-bold text-rose-400">{data.unreadCount}</p>
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">Not yet opened or marked read</p>
        </article>
        <article className="rounded-2xl border border-amber-400/20 bg-amber-400/[.04] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--text-muted)]">Needs action</p>
          <p className="mt-2 text-3xl font-bold text-amber-400">{data.actionRequiredCount}</p>
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">Remains active until resolved</p>
        </article>
        <article className="rounded-2xl border border-amber-400/20 bg-amber-400/[.04] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--text-muted)]">Needs attention</p>
          <p className="mt-2 text-3xl font-bold text-amber-300">{data.badgeCount}</p>
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">Unread or unresolved actions</p>
        </article>
        <article className="rounded-2xl border border-emerald-400/20 bg-emerald-400/[.04] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--text-muted)]">Read</p>
          <p className="mt-2 text-3xl font-bold text-emerald-400">{data.readCount}</p>
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">Seen notifications</p>
        </article>
        <article className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--text-muted)]">Resolved</p>
          <p className="mt-2 text-3xl font-bold text-[var(--text-primary)]">{data.resolvedCount}</p>
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">Completed action items</p>
        </article>
      </section>

      <section aria-labelledby="activity-breakdown" className="mb-7">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="activity-breakdown" className="text-lg font-semibold text-[var(--text-primary)]">
              Activity breakdown
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Every activity type is counted independently. Unread items and unresolved actions remain visible in the global attention total.
            </p>
          </div>
          {category !== "all" && (
            <button
              type="button"
              onClick={() => setCategory("all")}
              className="text-xs font-semibold text-[#b9adef] hover:text-[#d0c8f5]"
            >
              Clear category filter
            </button>
          )}
        </div>
        {data.categoryCounts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] px-5 py-8 text-center text-sm text-[var(--text-muted)]">
            Activity categories will appear here when notifications are received.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {data.categoryCounts.map((item) => {
              const selected = category === item.category;
              return (
                <button
                  key={item.category}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setCategory(selected ? "all" : item.category)}
                  className={`rounded-2xl border p-4 text-left transition sm:p-5 ${
                    selected
                      ? "border-[#8f7ce0]/55 bg-[#5947a5]/[.12] shadow-none"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#8f7ce0]/30 hover:bg-[var(--bg-surface-2)]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      {categoryLabel(item.category)}
                    </span>
                    <span className="rounded-full bg-[var(--bg-surface-2)] px-2.5 py-1 text-xs font-bold text-[var(--text-primary)]">
                      {item.total}
                    </span>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 text-[11px] sm:grid-cols-4">
                    <span className="text-[var(--text-muted)]">{item.total} total</span>
                    <span className="text-rose-400">{item.unread} unread</span>
                    <span className="text-amber-400">{item.actionRequired} open actions</span>
                    <span className="text-emerald-400">{item.resolved} resolved</span>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
                    <span className="text-[10px] font-medium text-[var(--text-muted)]">Needs attention</span>
                    <span className="rounded-md border border-amber-400/20 bg-amber-400/[.06] px-2 py-1 text-[11px] font-bold text-amber-300">{item.badgeCount}</span>
                  </div>
                  <span className="mt-3 block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {selected ? "Filtering this activity" : "Filter this activity"}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-sm">
        <div className="flex flex-col gap-4 border-b border-[var(--border-subtle)] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal size={16} className="text-cyan-300" />
              <h2 className="text-base font-semibold text-[var(--text-primary)]">Notification activity</h2>
              {category !== "all" && (
                <span className="rounded-full bg-cyan-400/10 px-2.5 py-1 text-[10px] font-semibold text-cyan-300">
                  {categoryLabel(category)}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void update(null, "read")} disabled={data.unreadCount === 0} className="inline-flex min-h-9 items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] disabled:opacity-40"><CheckCheck size={14} />Mark all read</button>
              <button type="button" onClick={() => void update(null, "unread")} disabled={data.readCount === 0} className="inline-flex min-h-9 items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold text-amber-300 disabled:opacity-40">Mark all unread</button>
              {selectedIds.length > 0 && <>
                <button type="button" onClick={() => void update(null, "read", selectedIds)} className="rounded-xl border border-cyan-400/30 px-3 py-2 text-xs text-cyan-300">Mark selected read ({selectedIds.length})</button>
                <button type="button" onClick={() => void update(null, "unread", selectedIds)} className="rounded-xl border border-amber-400/30 px-3 py-2 text-xs text-amber-300">Mark selected unread</button>
              </>}
              <button type="button" onClick={() => setSelectedIds(visibleNotifications.map(n=>n.id))} disabled={!visibleNotifications.length} className="rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)] disabled:opacity-40">Select visible</button>
              {selectedIds.length>0&&<button type="button" onClick={()=>setSelectedIds([])} className="rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-muted)]">Clear selection</button>}
            </div>
          </div>

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-1.5" aria-label="Filter by notification status">
              {FILTERS.map((filter) => {
                const selectedCategoryCounts = data.categoryCounts.find((item) => item.category === category);
                const categoryStateCounts: Record<string, number> = selectedCategoryCounts ? {
                  totalCount: selectedCategoryCounts.total,
                  unreadCount: selectedCategoryCounts.unread,
                  readCount: selectedCategoryCounts.read,
                  actionRequiredCount: selectedCategoryCounts.actionRequired,
                  resolvedCount: selectedCategoryCounts.resolved,
                } : {};
                const count = selectedCategoryCounts
                  ? categoryStateCounts[filter.countKey] ?? 0
                  : data[filter.countKey as keyof Result] as number;
                return (
                <button
                  key={filter.id}
                  type="button"
                  aria-pressed={state === filter.id}
                  onClick={() => setState(filter.id)}
                  className={`rounded-full px-3 py-2 text-xs font-semibold transition ${
                    state === filter.id
                      ? "bg-cyan-400/15 text-cyan-300 ring-1 ring-inset ring-cyan-400/25"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <span>{filter.label}</span>
                  <span className={`ml-1.5 rounded-md px-1.5 py-0.5 text-[10px] tabular-nums ${
                    state === filter.id ? "bg-white/10 text-white" : "bg-[var(--bg-surface-2)] text-[var(--text-muted)]"
                  }`}>{count}</span>
                </button>
              );})}
            </div>
            <label className="flex min-h-10 min-w-0 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-[var(--text-muted)] lg:w-72">
              <Search size={15} />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search notifications..."
                aria-label="Search notifications"
                className="min-w-0 flex-1 bg-transparent text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
              />
            </label>
          </div>
        </div>

        {error && (
          <p role="alert" className="border-b border-rose-400/20 bg-rose-400/[.05] px-4 py-3 text-sm text-rose-300">
            {error}
          </p>
        )}

        {visibleNotifications.length === 0 ? (
          <div className="px-5 py-16 text-center">
            <Inbox size={34} className="mx-auto text-[var(--text-muted)]" />
            <p className="mt-3 text-sm font-semibold text-[var(--text-primary)]">No notifications found</p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Try another status filter or clear your search.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {visibleNotifications.map((notice) => (
              <article key={notice.id} className="flex gap-3 p-4 transition hover:bg-[var(--bg-surface-2)]/50 sm:gap-4 sm:p-5">
                <input type="checkbox" aria-label={`Select notification: ${notice.title}`} checked={selectedIds.includes(notice.id)} onChange={event=>setSelectedIds(current=>event.target.checked?[...current,notice.id]:current.filter(id=>id!==notice.id))} className="mt-2 h-4 w-4 shrink-0 accent-cyan-400" />
                <span
                  aria-label={notice.readAt ? "Read" : "Unread"}
                  className={`mt-2 h-2.5 w-2.5 shrink-0 rounded-full ${
                    notice.status === "resolved"
                      ? "bg-emerald-400"
                      : notice.readAt
                        ? "bg-slate-500"
                        : "bg-rose-500"
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">{notice.title}</h3>
                    <span className="rounded-full bg-[var(--bg-surface-2)] px-2 py-1 text-[10px] font-semibold text-[var(--text-secondary)]">
                      {categoryLabel(notice.category)}
                    </span>
                    {notice.requiresAction && notice.status === "open" && (
                      <span className="rounded-full bg-amber-400/10 px-2 py-1 text-[10px] font-semibold text-amber-300">
                        Action required
                      </span>
                    )}
                    {notice.status === "resolved" && (
                      <span className="rounded-full bg-emerald-400/10 px-2 py-1 text-[10px] font-semibold text-emerald-300">
                        Resolved
                      </span>
                    )}
                    {notice.priority === "urgent" || notice.priority === "high" ? (
                      <span className="text-[10px] font-bold uppercase tracking-wide text-rose-400">
                        {notice.priority}
                      </span>
                    ) : null}
                  </div>

                  <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-6 text-[var(--text-secondary)]">
                    {notice.body}
                  </p>
                  <p className="mt-2 text-[11px] text-[var(--text-muted)]">{formatDate(notice.createdAt)}</p>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                    {notice.href && (
                      <Link
                        href={notice.href}
                        onClick={() => {
                          if (!notice.readAt) void update(notice.id, "read");
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300 hover:text-cyan-200"
                      >
                        {notice.actionLabel || "Open details"}
                        <ExternalLink size={12} />
                      </Link>
                    )}
                    {notice.readAt ? (
                      <button
                        type="button"
                        onClick={() => void update(notice.id, "unread")}
                        className="text-xs font-medium text-amber-300 hover:text-amber-200"
                      >
                        Mark unread
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void update(notice.id, "read")}
                        className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        Mark read
                      </button>
                    )}
                    {notice.requiresAction && notice.status === "open" && (
                      <button
                        type="button"
                        onClick={() => void update(notice.id, "resolve")}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 hover:text-emerald-300"
                      >
                        <CircleCheck size={13} />
                        Mark completed
                      </button>
                    )}
                    {notice.status === "resolved" && (
                      <button
                        type="button"
                        onClick={() => void update(notice.id, "reopen")}
                        className="text-xs font-medium text-amber-300 hover:text-amber-200"
                      >
                        Reopen action
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
        <div className="flex flex-col gap-3 border-t border-[var(--border-subtle)] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className="text-xs text-[var(--text-muted)]" aria-live="polite">
            Loaded {data.notifications.length.toLocaleString("en")} of {data.filteredCount.toLocaleString("en")} notifications
            {category !== "all" ? ` in ${categoryLabel(category)}` : ""}
          </p>
          {data.hasMore && data.nextCursor && (
            <button
              type="button"
              onClick={() => void load(data.nextCursor || undefined, true)}
              disabled={refreshing}
              className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[#8f7ce0]/40 hover:bg-[var(--surface-hover)] disabled:cursor-wait disabled:opacity-50"
            >
              {refreshing ? "Loading…" : "Load older notifications"}
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
