"use client";

import { useCallback, useEffect, useState } from "react";

type OperationResult = Record<string, unknown> & { deleted?: number };
type Operation = {
  operationKey: string;
  kind: string;
  status: string;
  executeAt: string;
  lastError?: string;
  result?: OperationResult;
  createdBy?: string;
  createdAt?: string;
  completedAt?: string;
  cancelledAt?: string;
  initiator?: { name: string; email: string };
};

function toLocalDateTime(value: string) {
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

export default function FounderOperationsClient() {
  const [rows, setRows] = useState<Operation[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [now, setNow] = useState(0);
  const [editing, setEditing] = useState("");
  const [executeAt, setExecuteAt] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/founder/operations", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load scheduled operations.");
      setRows(data.operations || []);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load scheduled operations.");
    }
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => { void load(); }, 0);
    const timer = window.setInterval(() => {
      setNow(Date.now());
      void load();
    }, 15_000);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(timer);
    };
  }, [load]);

  async function cancel(operationKey: string) {
    if (!window.confirm("Cancel this scheduled operation? Its existing confirmation link will no longer work.")) return;
    const response = await fetch("/api/founder/operations", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ operationKey }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Cancellation failed.");
      return;
    }
    setNotice("Operation cancelled and its confirmation link invalidated.");
    void load();
  }

  async function saveEdit(operationKey: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/founder/operations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operationKey, executeAt: new Date(executeAt).toISOString(), email, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not edit operation.");
      setNotice("Updated schedule submitted. A new single-use confirmation email has been sent; the previous link is invalid.");
      setEditing("");
      setPassword("");
      void load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Update failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3">
      {error && <p className="rounded-lg border border-red-500/30 p-3 text-sm text-red-400">{error}</p>}
      {notice && <p className="rounded-lg border border-cyan-500/30 p-3 text-sm text-cyan-300">{notice}</p>}
      {rows.length ? rows.map((operation) => (
        <article key={operation.operationKey} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-semibold capitalize">{operation.kind.replace(/_/g, " ")}</h2>
              <p className="text-xs text-[var(--text-muted)]">{new Date(operation.executeAt).toLocaleString()}</p>
              <p className="text-xs text-[var(--text-muted)]">Initiated by: {operation.initiator?.name || operation.createdBy || "Unknown"}{operation.initiator?.email ? ` · ${operation.initiator.email}` : ""}</p>
              <p className="text-xs text-[var(--text-muted)]">Created: {operation.createdAt ? new Date(operation.createdAt).toLocaleString() : "—"}</p>
              <p className="text-xs text-[var(--text-muted)]">
                Status: {operation.status}
                {operation.status === "scheduled" && now > 0 ? ` · ${Math.max(0, Math.floor((new Date(operation.executeAt).getTime() - now) / 1000)).toLocaleString()} seconds remaining` : ""}
              </p>
              {operation.lastError && <p className="mt-1 text-xs text-red-400">{operation.lastError}</p>}
              {operation.completedAt && <p className="mt-1 text-xs text-[var(--text-muted)]">Completed: {new Date(operation.completedAt).toLocaleString()}</p>}
              {operation.cancelledAt && <p className="mt-1 text-xs text-[var(--text-muted)]">Cancelled: {new Date(operation.cancelledAt).toLocaleString()}</p>}
              {typeof operation.result?.deleted === "number" && <p className="mt-1 text-xs text-[var(--text-secondary)]">Deleted accounts: {operation.result.deleted} · affected IDs retained in the audit result.</p>}
            </div>
            {["scheduled", "pending_confirmation"].includes(operation.status) && (
              <div className="flex flex-wrap gap-2">
                <button onClick={() => { setEditing(operation.operationKey); setExecuteAt(toLocalDateTime(operation.executeAt)); setError(""); setNotice(""); }} className="rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs">Edit schedule</button>
                <button onClick={() => void cancel(operation.operationKey)} className="rounded-lg border border-red-500/40 px-3 py-2 text-xs text-red-300">Cancel / revoke</button>
              </div>
            )}
          </div>
          {editing === operation.operationKey && (
            <form onSubmit={(event) => { event.preventDefault(); void saveEdit(operation.operationKey); }} className="mt-4 grid gap-3 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-2">
              <label className="text-xs">New execution date/time<input required type="datetime-local" value={executeAt} onChange={(event) => setExecuteAt(event.target.value)} className="mt-1 w-full rounded-lg border bg-[var(--bg-surface-2)] p-2 text-sm" /></label>
              <label className="text-xs">Authorized account email<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 w-full rounded-lg border bg-[var(--bg-surface-2)] p-2 text-sm" /></label>
              <label className="text-xs sm:col-span-2">Authorized account password<input required type="password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 w-full rounded-lg border bg-[var(--bg-surface-2)] p-2 text-sm" /></label>
              <div className="flex gap-2 sm:col-span-2">
                <button disabled={busy} className="rounded-lg bg-violet-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy ? "Sending…" : "Save and re-confirm by email"}</button>
                <button type="button" onClick={() => { setEditing(""); setPassword(""); }} className="rounded-lg border px-4 py-2 text-xs">Close</button>
              </div>
              <p className="text-xs text-[var(--text-muted)] sm:col-span-2">Editing invalidates the previous confirmation link. The new date/time takes effect only after confirming the new email link and re-entering your password.</p>
            </form>
          )}
        </article>
      )) : (
        <p className="rounded-xl border border-[var(--border-subtle)] p-5 text-sm text-[var(--text-muted)]">No scheduled operations.</p>
      )}
    </section>
  );
}
