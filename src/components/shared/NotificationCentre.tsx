"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bell, CheckCheck, Inbox, ExternalLink, RefreshCw, Search,
  SlidersHorizontal, CircleCheck, CircleAlert, MessageSquareText,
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
  resolvedAt?: string | null;
  createdAt: string;
};
type CategorySummary = {
  category: string;
  totalCount: number;
  unreadCount: number;
  actionRequiredCount: number;
  pendingCount: number;
};
type Result = {
  notifications: Notice[];
  unreadCount: number;
  actionRequiredCount: number;
  badgeCount: number;
  totalCount: number;
  resolvedCount: number;
  categorySummaries: CategorySummary[];
};

const STATE_FILTERS = [
  { id: "all", label: "All activity" },
  { id: "unread", label: "Unread" },
  { id: "read", label: "Read" },
  { id: "action", label: "Needs action" },
  { id: "resolved", label: "Resolved" },
];

function categoryLabel(value: string) {
  const known: Record<string, string> = {
    "ai-task-completed": "AI task completed",
    "ai-task-failed": "AI task failed",
    "ai-approval": "AI approval",
    "ai-provider-failure": "AI provider alerts",
    "customer-support": "Client support messages",
    "customer-support-reply": "Support replies",
    "customer-support-status": "Support status updates",
    "support-assignment": "Support assignments",
    "support-escalation": "Support escalations",
    "client-project-request": "Client project requests",
    "project-change-request": "Project change requests",
    "client-project-review": "Project feedback",
    "recruitment-application": "Job applications",
    "consultation-request": "Consultation requests",
    "customer-enquiry": "Customer enquiries",
    "contact": "Website contact messages",
    "payment-failed": "Failed payments",
    "payment-confirmed": "Payment confirmations",
    "payment-received": "Payments received",
    "invoice-issued": "Invoices issued",
    "refund-failed": "Failed refunds",
    "refund-processed": "Refunds processed",
    "proposal-issued": "Proposals issued",
    "quote-issued": "Quotations issued",
    "contract-issued": "Contracts issued",
    "order-created": "Orders created",
    "project-deliverable": "Project deliverables",
    "project-milestone": "Project milestones",
    "project-status": "Project status updates",
    "project-task": "Project tasks",
    "project-created": "Projects created",
    "project-assignment": "Project assignments",
    "testimonial-review": "Testimonials for review",
    "reviews": "Client reviews",
    "analytics": "Analytics activity",
    "notification-test": "Notification tests",
    "push": "Notification system",
    "workforce": "Team & workforce updates",
    "workspace": "Workspace activity",
    "workspace-message": "Team member messages",
    "workspace-invitation": "Workspace invitations",
    "workspace-comment": "Workspace comments",
    "admin-message": "Admin messages",
    "role-change-request": "Team member requests",
    "client-enquiry": "Client enquiry updates",
    "client-enquiry-assignment": "Assigned client enquiries",
  };
  return known[value] || value.replace(/[-_]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDate(value: string) {
  return new Date(value).toLocaleString("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function NotificationBell({ href, className }: { href: string; className?: string }) {
  const [count, setCount] = useState(0);
  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/platform/notifications?limit=1", { cache: "no-store" });
      if (response.ok) {
        const data = await response.json();
        setCount(Number(data.badgeCount ?? data.unreadCount ?? 0));
      }
    } catch {
      // Keep the last known badge count when the network is temporarily unavailable.
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => void refresh(), 0);
    const interval = window.setInterval(() => void refresh(), 15000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);

  return (
    <Link
      href={href}
      aria-label={count > 0 ? "Notifications, " + count + " requiring attention" : "Notifications"}
      title="Notifications"
      className={className || "relative inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"}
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
  const [data, setData] = useState<Result>({
    notifications: [],
    unreadCount: 0,
    actionRequiredCount: 0,
    badgeCount: 0,
    totalCount: 0,
    resolvedCount: 0,
    categorySummaries: [],
  });
  const [state, setState] = useState("all");
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const params = new URLSearchParams({ limit: "100", state });
      if (category !== "all") params.set("category", category);
      const response = await fetch("/api/platform/notifications?" + params.toString(), { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load notifications.");
      setData({
        notifications: Array.isArray(result.notifications) ? result.notifications : [],
        unreadCount: Number(result.unreadCount || 0),
        actionRequiredCount: Number(result.actionRequiredCount || 0),
        badgeCount: Number(result.badgeCount || 0),
        totalCount: Number(result.totalCount || 0),
        resolvedCount: Number(result.resolvedCount || 0),
        categorySummaries: Array.isArray(result.categorySummaries) ? result.categorySummaries : [],
      });
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load notifications.");
    } finally {
      setRefreshing(false);
    }
  }, [state, category]);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => void load(), 0);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 15000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  async function update(id: string | null, action: string) {
    try {
      const response = await fetch("/api/platform/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(id ? { id, action } : { markAllRead: true }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Notification update failed.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Notification update failed.");
    }
  }

  const showFullCategoryCatalog = !homeHref.startsWith("/client") && !homeHref.startsWith("/workforce");
  const visibleCategorySummaries = useMemo(
    () => showFullCategoryCatalog
      ? data.categorySummaries
      : data.categorySummaries.filter((summary) => summary.totalCount > 0),
    [data.categorySummaries, showFullCategoryCatalog],
  );

  const filteredItems = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return data.notifications;
    return data.notifications.filter((item) =>
      [item.title, item.body, item.category].some((value) => value.toLowerCase().includes(term)),
    );
  }, [data.notifications, query]);

  const metricCards = [
    { label: "All notifications", value: data.totalCount, detail: "All active and resolved records", icon: Bell, tone: "text-[var(--text-primary)]" },
    { label: "Pending attention", value: data.badgeCount, detail: "Unread or still awaiting action", icon: CircleAlert, tone: "text-amber-300" },
    { label: "Unread", value: data.unreadCount, detail: "Not yet opened or marked read", icon: MessageSquareText, tone: "text-cyan-300" },
    { label: "Action required", value: data.actionRequiredCount, detail: "Remains pending until resolved", icon: CircleAlert, tone: "text-orange-300" },
    { label: "Resolved", value: data.resolvedCount, detail: "Completed and closed items", icon: CircleCheck, tone: "text-emerald-300" },
  ];

  return (
    <main className="mx-auto w-full max-w-[1440px] space-y-7 pb-16">
      <header className="flex flex-col gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-sm sm:flex-row sm:items-end sm:justify-between sm:p-7">
        <div className="max-w-3xl">
          <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-cyan-300">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-300" /> Operations overview
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl">Notification centre</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">
            Every platform event in one place. Reading a notification does not clear an outstanding action; it leaves the attention count only when the required work is resolved.
          </p>
          <p className="mt-2 text-xs text-[var(--text-muted)]">Automatically refreshes every 15 seconds while this page is visible.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => void load()} disabled={refreshing} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] transition hover:border-cyan-400/40 disabled:opacity-60">
            <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} /> Refresh
          </button>
          <Link href={homeHref} className="inline-flex min-h-11 items-center rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm font-semibold text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)]">
            Back to dashboard
          </Link>
        </div>
      </header>

      <section aria-label="Notification analytics" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {metricCards.map((metric) => {
          const Icon = metric.icon;
          return (
            <article key={metric.label} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-sm sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">{metric.label}</p>
                <Icon size={17} className={metric.tone} />
              </div>
              <p className={"mt-3 text-3xl font-bold tracking-tight " + metric.tone}>{metric.value.toLocaleString("en-NG")}</p>
              <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">{metric.detail}</p>
            </article>
          );
        })}
      </section>

      <section className="space-y-3" aria-label="Notification counts by activity">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[var(--text-primary)]">Activity breakdown</h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">Pending counts are grouped by the exact activity type, not combined into one generic category.</p>
          </div>
          <span className="text-xs text-[var(--text-muted)]">{visibleCategorySummaries.length} activity types</span>
        </div>
        {visibleCategorySummaries.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-sm text-[var(--text-muted)]">Activity counts will appear here when notifications are generated.</div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {visibleCategorySummaries.map((summary) => {
              const selected = category === summary.category;
              return (
                <button
                  key={summary.category}
                  type="button"
                  onClick={() => { setCategory(selected ? "all" : summary.category); setState("all"); }}
                  aria-pressed={selected}
                  className={"rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 " + (selected ? "border-cyan-300/50 bg-cyan-300/[0.08]" : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-cyan-300/30")}
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-sm font-semibold leading-5 text-[var(--text-primary)]">{categoryLabel(summary.category)}</span>
                    <span className={"rounded-lg px-2.5 py-1 text-sm font-bold " + (summary.pendingCount ? "bg-amber-400/10 text-amber-300" : "bg-[var(--bg-surface-2)] text-[var(--text-muted)]")}>{summary.pendingCount}</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)]">
                    <span>{summary.totalCount} total</span>
                    <span>{summary.unreadCount} unread</span>
                    <span>{summary.actionRequiredCount} action required</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-sm">
        <div className="flex flex-col gap-4 border-b border-[var(--border-subtle)] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[var(--text-primary)]">Notification activity</h2>
              <p className="mt-1 text-xs text-[var(--text-muted)]">Filter by activity type and whether an item has been read or resolved.</p>
            </div>
            <button type="button" onClick={() => void update(null, "read")} disabled={data.unreadCount === 0} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-40">
              <CheckCheck size={14} /> Mark all read
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_minmax(220px,280px)]">
            <label className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 focus-within:border-cyan-300/50">
              <Search size={16} className="shrink-0 text-[var(--text-muted)]" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search notifications…" aria-label="Search notifications" className="min-w-0 flex-1 bg-transparent text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]" />
            </label>
            <label className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3">
              <SlidersHorizontal size={16} className="shrink-0 text-[var(--text-muted)]" />
              <span className="sr-only">Filter by activity type</span>
              <select value={category} onChange={(event) => setCategory(event.target.value)} className="min-w-0 flex-1 bg-transparent text-sm text-[var(--text-primary)] outline-none">
                <option value="all">All activity types</option>
                {data.categorySummaries.map((summary) => <option key={summary.category} value={summary.category}>{categoryLabel(summary.category)}</option>)}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap gap-2" aria-label="Filter by read and action status">
            {STATE_FILTERS.map((filter) => (
              <button key={filter.id} type="button" onClick={() => setState(filter.id)} aria-pressed={state === filter.id} className={"min-h-9 rounded-full px-3.5 py-2 text-xs font-semibold transition " + (state === filter.id ? "bg-cyan-300/15 text-cyan-200 ring-1 ring-cyan-300/30" : "bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]")}>
                {filter.label}
              </button>
            ))}
          </div>
        </div>

        {error && <p role="alert" className="border-b border-rose-400/20 bg-rose-400/5 px-5 py-3 text-sm text-rose-300">{error}</p>}

        {filteredItems.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <Inbox size={30} className="mx-auto text-[var(--text-muted)]" />
            <p className="mt-3 text-sm font-semibold text-[var(--text-primary)]">No matching notifications</p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">Try another activity type or status filter.</p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {filteredItems.map((item) => (
              <article key={item.id} className={"flex flex-col gap-3 p-4 transition-colors sm:flex-row sm:items-start sm:px-5 " + (item.readAt ? "" : "bg-cyan-300/[0.025]")}>
                <span className={"mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full " + (item.status === "resolved" ? "bg-emerald-400" : item.readAt ? "bg-slate-500" : "bg-cyan-300")} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">{item.title}</h3>
                    <span className="rounded-full bg-[var(--bg-surface-2)] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">{categoryLabel(item.category)}</span>
                    {item.requiresAction && item.status === "open" && <span className="rounded-full bg-amber-400/10 px-2.5 py-1 text-[10px] font-semibold text-amber-300">Needs action</span>}
                    {item.status === "resolved" && <span className="rounded-full bg-emerald-400/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-300">Resolved</span>}
                    {!item.readAt && <span className="rounded-full bg-cyan-400/10 px-2.5 py-1 text-[10px] font-semibold text-cyan-200">Unread</span>}
                  </div>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-[var(--text-secondary)]">{item.body}</p>
                  <p className="mt-2 text-[11px] text-[var(--text-muted)]">{formatDate(item.createdAt)}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    {item.href && <Link href={item.href} onClick={() => { if (!item.readAt) void update(item.id, "read"); }} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg text-xs font-semibold text-cyan-200 hover:text-cyan-100">{item.actionLabel || "Open related activity"} <ExternalLink size={13} /></Link>}
                    <button type="button" onClick={() => void update(item.id, item.readAt ? "unread" : "read")} className="min-h-9 rounded-lg px-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]">
                      {item.readAt ? "Mark unread" : "Mark read"}
                    </button>
                    {item.requiresAction && item.status === "open" && <button type="button" onClick={() => void update(item.id, "resolve")} className="min-h-9 rounded-lg px-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-400/10">Mark resolved</button>}
                    {item.status === "resolved" && <button type="button" onClick={() => void update(item.id, "reopen")} className="min-h-9 rounded-lg px-2 text-xs font-semibold text-amber-300 hover:bg-amber-400/10">Reopen</button>}
                    <button type="button" onClick={() => setExpandedId((current) => current === item.id ? null : item.id)} aria-expanded={expandedId === item.id} className="min-h-9 rounded-lg px-2 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-surface-2)]">
                      {expandedId === item.id ? "Hide details" : "Details"}
                    </button>
                  </div>
                  {expandedId === item.id && (
                    <div className="mt-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
                      <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                        <div><dt className="text-[var(--text-muted)]">Activity type</dt><dd className="mt-1 font-semibold text-[var(--text-primary)]">{categoryLabel(item.category)}</dd></div>
                        <div><dt className="text-[var(--text-muted)]">Priority</dt><dd className="mt-1 font-semibold capitalize text-[var(--text-primary)]">{item.priority}</dd></div>
                        <div><dt className="text-[var(--text-muted)]">Workflow status</dt><dd className="mt-1 font-semibold capitalize text-[var(--text-primary)]">{item.status.replaceAll("_", " ")}</dd></div>
                      </dl>
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
        <div className="border-t border-[var(--border-subtle)] px-5 py-3 text-[11px] text-[var(--text-muted)]">
          Showing {filteredItems.length} of up to 100 notifications for this filter. The global header badge counts every unread or unresolved action-required item.
        </div>
      </section>
    </main>
  );
}
