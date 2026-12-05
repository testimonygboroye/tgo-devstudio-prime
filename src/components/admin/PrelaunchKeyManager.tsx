"use client";

import { useState } from "react";
import { Check, Copy, KeyRound, RefreshCw, ShieldAlert, Sparkles } from "lucide-react";

export default function PrelaunchKeyManager() {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function rotate() {
    const warning = key
      ? "Create another team key? The key currently displayed and every older shared key will stop working. Devices already authorised will remain authorised."
      : "Generate a new team access key? Any previous shared key will stop working. Devices already authorised will remain authorised.";
    if (!window.confirm(warning)) return;
    setBusy(true); setError(""); setNotice(""); setCopied(false);
    try {
      const response = await fetch("/api/prelaunch-key", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok || !data.success || typeof data.accessKey !== "string") {
        throw new Error(data.error || "A new team key could not be created.");
      }
      setKey(data.accessKey);
      setNotice(data.message || "New team key created.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Key rotation failed.");
    } finally {
      setBusy(false);
    }
  }

  async function copyKey() {
    if (!key) return;
    try {
      await navigator.clipboard.writeText(key);
      setCopied(true);
    } catch {
      setError("Clipboard access was unavailable. Select and copy the key manually.");
    }
  }

  return (
    <section className="rounded-2xl border border-cyan-400/25 bg-gradient-to-br from-[#111b3b] to-[#0b1228] p-5 text-white shadow-xl sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-300/20 bg-cyan-300/10 text-cyan-200"><KeyRound size={20}/></span>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold tracking-[.2em] text-cyan-300">FOUNDER SECURITY CONTROL</p>
          <h2 className="mt-1 text-lg font-semibold">Team access key</h2>
          <p className="mt-2 text-sm leading-6 text-slate-300">Create a replacement shared key if the current one is lost. Only the latest key will unlock new devices. The key is stored as a one-way hash and is shown only once after creation.</p>
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-3 rounded-xl border border-amber-300/20 bg-amber-300/[.06] p-4 sm:flex-row sm:items-start">
        <ShieldAlert size={17} className="mt-0.5 shrink-0 text-amber-200"/>
        <p className="text-xs leading-6 text-amber-100/90">Rotating this key does <strong>not</strong> log out or relock devices that were already authorised. Use the separate “Clear authorised devices” control only when you intentionally want every device to verify again.</p>
      </div>

      {key && <div className="mt-5 rounded-xl border border-emerald-300/25 bg-emerald-300/[.06] p-4">
        <p className="text-[10px] font-semibold tracking-[.18em] text-emerald-200">NEW KEY · COPY IT NOW</p>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <code className="min-h-11 flex-1 break-all rounded-lg border border-white/10 bg-black/25 px-3 py-3 text-sm text-white">{key}</code>
          <button type="button" onClick={() => void copyKey()} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-emerald-300 px-4 text-sm font-semibold text-[#071126]"><Copy size={15}/>{copied ? "Copied" : "Copy key"}</button>
        </div>
        <p className="mt-2 text-xs leading-5 text-slate-400">For security, this key cannot be displayed again after you leave or refresh this page. Store it in your approved password manager and share it only with authorised team members.</p>
      </div>}

      {error && <p role="alert" className="mt-4 rounded-lg bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
      {notice && <p role="status" className="mt-4 flex items-start gap-2 text-sm text-emerald-200"><Check size={16} className="mt-0.5 shrink-0"/>{notice}</p>}

      <button type="button" onClick={() => void rotate()} disabled={busy} className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-cyan-300 px-5 text-sm font-bold text-[#071126] transition hover:bg-cyan-200 disabled:opacity-50">
        {busy ? <RefreshCw size={16} className="animate-spin"/> : <Sparkles size={16}/>}
        {busy ? "Creating secure key…" : "Generate new team key"}
      </button>
    </section>
  );
}
