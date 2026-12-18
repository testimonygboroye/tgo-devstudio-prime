"use client";

import { useEffect, useState } from "react";

type Breakdown = {
  path?: string;
  views?: number;
  visitors?: number;
  country?: string;
  device?: string;
  browser?: string;
  operatingSystem?: string;
  source?: string;
  medium?: string;
  campaign?: string;
  eventName?: string;
  count?: number;
  uniqueVisitors?: number;
  conversionRate?: number;
};

type Archive = {
  _id: string;
  surface: string;
  startedAt: string;
  endedAt?: string;
  archivedAt?: string;
  archiveReason?: string;
  reporting?: Record<string, unknown>;
};

const rows = (value: unknown): Breakdown[] => Array.isArray(value) ? value as Breakdown[] : [];
const formatDate = (value?: string) => value ? new Date(value).toLocaleString() : "—";
const formatNumber = (value: unknown) => typeof value === "string" ? value : Number(value || 0).toLocaleString();

export default function AnalyticsArchivesClient() {
  const [items, setItems] = useState<Archive[]>([]);
  const [surface, setSurface] = useState("all");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/analytics/archives" + (surface === "all" ? "" : "?surface=" + surface), { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Archive load failed.");
        if (active) setItems(data.archives || []);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "Archive load failed.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [surface]);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="text-sm font-medium">
          Archived portal
          <select value={surface} onChange={(event) => { setLoading(true); setError(""); setSurface(event.target.value); }} className="ml-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
            <option value="all">All archived reports</option><option value="overall">Overall platform</option>
            <option value="public">Public website</option>
            <option value="client">Client portal (including client workspaces)</option>
            <option value="admin">Admin portal (including admin workforce)</option>
          </select>
        </label>
        <span className="text-xs text-[var(--text-muted)]">{items.length} archived reporting periods</span>
      </div>
      {error && <p className="text-sm text-red-400">{error}</p>}
      {loading ? (
        <p className="rounded-xl border border-[var(--border-subtle)] p-5 text-sm text-[var(--text-muted)]">Loading archived reports…</p>
      ) : items.length ? items.map((archive) => {
        const report = archive.reporting || {};
        const metrics: Array<[string, unknown]> = [
          ["Page views", report.pageViews],
          ["Unique visitors", report.uniqueVisitors],
          ["Sessions", report.sessions],
          ["Conversions", report.conversions],
          ["Conversion rate", `${Number(report.conversionRate || 0).toFixed(2)}%`],
          ["Analytics events", report.analyticsEvents],
          ["Contact enquiries", report.contactSubmissions],
        ];
        return (
          <article key={archive._id} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="flex flex-wrap justify-between gap-2">
              <h2 className="font-semibold">{archive.surface === "all" ? "Overall platform" : archive.surface === "public" ? "Public website" : archive.surface === "client" ? "Client portal" : "Admin portal"} report</h2>
              <span className="text-xs text-[var(--text-muted)]">{archive.archiveReason || "manual"} rollover</span>
            </div>
            <p className="mt-2 text-xs text-[var(--text-muted)]">Reporting period: {formatDate(archive.startedAt)} — {formatDate(archive.endedAt)}</p>
            <p className="text-xs text-[var(--text-muted)]">Archived at: {formatDate(archive.archivedAt)}</p>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-6">
              {metrics.map(([label, value]) => (
                <div key={label} className="rounded-xl bg-[var(--bg-surface-2)] p-3">
                  <p className="text-xs text-[var(--text-muted)]">{label}</p>
                  <p className="mt-1 text-xl font-bold">{formatNumber(value)}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <div className="rounded-xl bg-[var(--bg-surface-2)] p-4">
                <h3 className="font-semibold">Traffic breakdown</h3>
                <p className="mt-2 text-xs text-[var(--text-muted)]">Top pages</p>
                {rows(report.topPages).slice(0, 8).map((item, index) => <p key={item.path || index} className="mt-1 flex justify-between gap-3 text-xs"><span className="break-all">{item.path || "Unknown page"}</span><b>{formatNumber(item.views)}</b></p>)}
                <p className="mt-3 text-xs text-[var(--text-muted)]">Traffic sources</p>
                {rows(report.sources).slice(0, 8).map((item, index) => <p key={item.source || index} className="mt-1 flex justify-between gap-3 text-xs"><span className="break-all">{item.source || "Direct / unknown"}</span><b>{formatNumber(item.visitors)}</b></p>)}
                <p className="mt-3 text-xs text-[var(--text-muted)]">Countries</p>
                {rows(report.countries).slice(0, 8).map((item, index) => <p key={item.country || index} className="mt-1 flex justify-between gap-3 text-xs"><span>{item.country || "Unknown"}</span><b>{formatNumber(item.visitors)}</b></p>)}
                <p className="mt-3 text-xs text-[var(--text-muted)]">Devices</p>
                {rows(report.devices).slice(0, 6).map((item, index) => <p key={item.device || index} className="mt-1 flex justify-between gap-3 text-xs"><span>{item.device || "Unknown"}</span><b>{formatNumber(item.visitors)}</b></p>)}
                <p className="mt-3 text-xs text-[var(--text-muted)]">Browsers</p>
                {rows(report.browsers).slice(0, 6).map((item, index) => <p key={item.browser || index} className="mt-1 flex justify-between gap-3 text-xs"><span>{item.browser || "Unknown"}</span><b>{formatNumber(item.visitors)}</b></p>)}
                <p className="mt-3 text-xs text-[var(--text-muted)]">Operating systems</p>
                {rows(report.operatingSystems).slice(0, 6).map((item, index) => <p key={item.operatingSystem || index} className="mt-1 flex justify-between gap-3 text-xs"><span>{item.operatingSystem || "Unknown"}</span><b>{formatNumber(item.visitors)}</b></p>)}
              </div>
              <div className="rounded-xl bg-[var(--bg-surface-2)] p-4">
                <h3 className="font-semibold">Conversion breakdown</h3>
                {rows(report.conversionBreakdown || report.conversionEvents).length ? rows(report.conversionBreakdown || report.conversionEvents).map((item, index) => (
                  <p key={item.eventName || index} className="mt-2 flex justify-between gap-3 text-xs"><span>{(item.eventName || "event").replaceAll("_", " ")}</span><b>{formatNumber(item.count)}</b><span className="ml-2 text-[var(--text-muted)]">{formatNumber(item.uniqueVisitors)} visitors · {Number(item.conversionRate || 0).toFixed(2)}%</span></p>
                )) : <p className="mt-2 text-xs text-[var(--text-muted)]">No event-based conversions in this archived period.</p>}
                <p className="mt-3 text-xs text-[var(--text-muted)]">Conversion denominator: {formatNumber(report.conversionDenominator ?? report.uniqueVisitors)} unique visitors</p>
                <p className="mt-3 text-xs text-[var(--text-muted)]">Newsletter subscriptions: {formatNumber(report.newsletterSubscriptions)} · Completed bookings: {formatNumber(report.completedBookings)}</p>
                <p className="mt-3 text-xs font-semibold text-[var(--text-muted)]">Campaign attribution</p>
                {rows(report.campaigns).slice(0, 10).map((item, index) => (
                  <p key={`${item.campaign || "campaign"}-${index}`} className="mt-1 text-xs text-[var(--text-secondary)]">{item.campaign || "Unlabelled campaign"} · {item.source || "unknown source"} / {item.medium || "unknown medium"} · {formatNumber(item.visitors)} visitors</p>
                ))}
              </div>
            </div>
            <details className="mt-4">
              <summary className="cursor-pointer text-sm font-semibold">Open complete archived report</summary>
              <pre className="mt-3 max-h-[32rem] overflow-auto whitespace-pre-wrap break-words rounded-xl bg-[var(--bg-surface-2)] p-3 text-xs">{JSON.stringify(report, null, 2)}</pre>
            </details>
          </article>
        );
      }) : <p className="rounded-xl border border-[var(--border-subtle)] p-5 text-sm text-[var(--text-muted)]">No archived analytics periods yet.</p>}
    </section>
  );
}
