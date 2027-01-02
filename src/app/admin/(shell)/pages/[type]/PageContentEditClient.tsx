"use client";

import { useCallback, useEffect, useState } from "react";
import { Clock3, RotateCcw, RefreshCw } from "lucide-react";
import RichTextEditor from "@/components/admin/RichTextEditor";

interface PageContentEditClientProps {
  type: "about" | "privacy-policy" | "terms-of-service" | "usage-policy" | "accessibility" | "data-deletion";
  defaultTitle?: string;
}
interface ContentVersion {
  _id: string;
  createdAt: string;
  actorName: string;
  changeType: "save" | "restore";
  note?: string;
  snapshot: { title?: string; content?: string };
}
async function authFetch(url: string, options?: RequestInit): Promise<Response> {
  let res = await fetch(url, options);
  if (res.status === 401) {
    const refreshRes = await fetch("/api/auth/refresh", { method: "POST" });
    if (refreshRes.ok) res = await fetch(url, options);
  }
  return res;
}

export default function PageContentEditClient({ type, defaultTitle }: PageContentEditClientProps) {
  const [title, setTitle] = useState(defaultTitle ?? "");
  const [content, setContent] = useState("<p>Start writing here...</p>");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedMessage, setSavedMessage] = useState("");
  const [isDefault, setIsDefault] = useState(false);
  const [versions, setVersions] = useState<ContentVersion[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [restoringId, setRestoringId] = useState("");
  const [historyError, setHistoryError] = useState("");

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const res = await authFetch(`/api/pages/${type}/versions`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || data.status !== "ok") throw new Error(data.message || "Could not load version history.");
      setVersions(Array.isArray(data.versions) ? data.versions : []);
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : "Could not load version history.");
    } finally { setHistoryLoading(false); }
  }, [type]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await authFetch(`/api/pages/${type}`);
        const data = await res.json();
        if (!res.ok || data.status !== "ok" || !data.page) throw new Error(data.message || "Could not load this page.");
        if (active) {
          setTitle(data.page.title);
          setContent(data.page.content);
          setIsDefault(Boolean(data.isDefault));
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load this page. Check your connection and try again.");
      } finally { if (active) setIsLoading(false); }
    }
    void load();
    void loadHistory();
    return () => { active = false; };
  }, [type, loadHistory]);

  async function handleSave() {
    setIsSaving(true); setError(""); setSavedMessage("");
    try {
      const res = await authFetch(`/api/pages/${type}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, content }),
      });
      const data = await res.json();
      if (!res.ok || data.status !== "ok") throw new Error(data.message || "Failed to save. If this keeps happening, try logging in again.");
      setIsDefault(false);
      setSavedMessage("Published successfully. The previous version is available in Version history.");
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save.");
    } finally { setIsSaving(false); }
  }

  async function handleRestore(version: ContentVersion) {
    if (!window.confirm(`Restore the version saved on ${new Date(version.createdAt).toLocaleString()}? Your current content will first be saved as a safety version.`)) return;
    setRestoringId(version._id); setHistoryError(""); setError(""); setSavedMessage("");
    try {
      const res = await authFetch(`/api/pages/${type}/versions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ versionId: version._id }),
      });
      const data = await res.json();
      if (!res.ok || data.status !== "ok" || !data.page) throw new Error(data.message || "Could not restore this version.");
      setTitle(data.page.title);
      setContent(data.page.content);
      setIsDefault(false);
      setSavedMessage(data.message || "Previous version restored successfully.");
      await loadHistory();
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : "Could not restore this version.");
    } finally { setRestoringId(""); }
  }

  if (isLoading) return <p className="text-neutral-400">Loading document...</p>;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[.18em] text-brand-cyan-400">Page management</p>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{isDefault ? "Editorial default loaded. Save to publish your editable version." : "This page is using its saved database content."}</p>
          </div>
          <a href={`/${type}`} target="_blank" rel="noreferrer" className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] hover:border-brand-cyan-400">View public page ↗</a>
        </div>
      </div>
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-7">
        <label className="block text-sm text-neutral-400">Page Title<input value={title} onChange={e => setTitle(e.target.value)} maxLength={150} className="mt-1 w-full max-w-xl rounded-md border border-base-800 bg-base-900 px-3 py-2 text-neutral-100 outline-none focus:border-brand-cyan-400"/></label>
        <div className="mt-6"><label className="block text-sm text-neutral-400">Content</label><div className="mt-1"><RichTextEditor content={content} onChange={setContent}/></div></div>
        {error && <p role="alert" className="mt-4 text-sm text-red-400">{error}</p>}
        {savedMessage && <p role="status" className="mt-4 text-sm text-brand-cyan-300">{savedMessage}</p>}
        <button onClick={handleSave} disabled={isSaving || !title.trim() || !content.trim()} className="mt-6 rounded-md brand-gradient-bg px-5 py-2 font-semibold text-base-950 disabled:opacity-60">{isSaving ? "Saving..." : "Save Document"}</button>
      </div>
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-7" aria-labelledby="cms-version-history-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em] text-brand-cyan-400"><Clock3 size={14}/> CMS recovery</p>
            <h2 id="cms-version-history-title" className="mt-1 text-xl font-semibold text-[var(--text-primary)]">Version history</h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">Previous published versions are saved automatically. Restore any version without losing the content currently published.</p>
          </div>
          <button type="button" onClick={() => void loadHistory()} disabled={historyLoading} className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] disabled:opacity-60"><RefreshCw size={14} className={historyLoading ? "animate-spin" : ""}/> Refresh</button>
        </div>
        {historyError && <p role="alert" className="mt-4 rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-400">{historyError}</p>}
        {historyLoading && versions.length === 0 && <p className="mt-5 text-sm text-[var(--text-secondary)]">Loading saved versions...</p>}
        {!historyLoading && versions.length === 0 && !historyError && <p className="mt-5 rounded-lg border border-dashed border-[var(--border-subtle)] p-4 text-sm text-[var(--text-secondary)]">No earlier published versions yet. The first save will preserve the editorial default, and later saves will preserve each previous published version.</p>}
        <div className="mt-5 space-y-3">
          {versions.map(version => (
            <article key={version._id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] p-4">
              <div className="min-w-0">
                <p className="font-semibold text-[var(--text-primary)]">{version.changeType === "restore" ? "Restored version" : "Previous published version"}</p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">{new Date(version.createdAt).toLocaleString()} · {version.actorName}</p>
                {version.note && <p className="mt-1 text-xs text-[var(--text-secondary)]">{version.note}</p>}
                {version.snapshot.title && <p className="mt-2 truncate text-sm text-[var(--text-primary)]">Title: {version.snapshot.title}</p>}
              </div>
              <button type="button" onClick={() => void handleRestore(version)} disabled={Boolean(restoringId)} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-sm font-semibold text-[var(--text-primary)] hover:border-brand-cyan-400 disabled:opacity-50"><RotateCcw size={14}/>{restoringId === version._id ? "Restoring..." : "Restore this version"}</button>
            </article>
          ))}
        </div>
        <p className="mt-4 text-xs text-[var(--text-secondary)]">The history retains the latest 50 versions for this page. Restores are recorded and the content being replaced is kept as a safety snapshot.</p>
      </section>
    </div>
  );
}
