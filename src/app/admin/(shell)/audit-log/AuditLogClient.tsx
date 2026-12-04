"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";

interface LogEntry {
  _id: string;
  actorName: string;
  method: string;
  path: string;
  action: string;
  createdAt: string;
}

export default function AuditLogClient() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const hasLoaded = useRef(false);

  const load = useCallback(async (silent = false) => {
    if (!silent && !hasLoaded.current) setIsLoading(true);
    setRefreshing(true);
    try {
      const res = await fetch("/api/audit-log", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || data.status !== "ok") throw new Error(data.message || "Failed to load audit log.");
      setLogs(data.logs || []);
      setError("");
      setLastUpdatedAt(new Date());
      hasLoaded.current = true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audit log. Try refreshing in a moment.");
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(true);
    }, 15000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load(true);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-base-800 bg-base-900/70 px-4 py-3">
        <p className="text-xs text-neutral-500">{lastUpdatedAt ? "Updated " + lastUpdatedAt.toLocaleTimeString() + " · Auto-refreshes every 15 seconds" : "Loading audit activity…"}</p>
        <button type="button" onClick={() => void load()} disabled={refreshing} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-base-700 px-3 py-2 text-xs font-semibold text-neutral-200 hover:border-cyan-400/50 disabled:opacity-60" aria-label="Refresh audit log">
          <RefreshCw size={15} className={refreshing ? "animate-spin" : ""}/> Refresh
        </button>
      </div>
      {error && (
        <p role="alert" className="rounded-md border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>
      )}
      {isLoading && !hasLoaded.current && <p className="text-neutral-400">Loading...</p>}
      {hasLoaded.current && !error && logs.length === 0 && <p className="text-neutral-400">No actions logged yet.</p>}
      <div className="space-y-2">
        {logs.map((log) => (
          <div key={log._id} className="rounded-md border border-base-800 bg-base-900 p-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-neutral-100">{log.actorName}</span>
              <span className="text-xs text-neutral-500">{new Date(log.createdAt).toLocaleString()}</span>
            </div>
            <p className="mt-1 text-neutral-400">{log.action}</p>
            <p className="mt-1 font-mono text-xs text-neutral-600">{log.method} {log.path}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
