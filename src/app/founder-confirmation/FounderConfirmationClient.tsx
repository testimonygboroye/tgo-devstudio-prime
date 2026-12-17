"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
export default function FounderConfirmationClient() {
  const params = useSearchParams();
  const operationKey = params.get("operation") || "";
  const token = params.get("token") || "";
  const [password,setPassword] = useState("");
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  async function confirm(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/founder/operations/confirm", { method:"POST", headers:{"Content-Type":"application/json"}, credentials:"same-origin", body:JSON.stringify({operationKey,token,password}) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Confirmation failed.");
      const completed = result.status === "executed";
      setMessage(completed ? "Confirmed successfully. The operation has completed. Redirecting you to the updated control page…" : "Confirmed successfully. The operation is scheduled. Redirecting you to Scheduled Operations…");
      setPassword("");
      if (typeof result.redirectTo === "string" && result.redirectTo.startsWith("/")) window.setTimeout(() => window.location.assign(result.redirectTo), 1800);
    } catch(error) { setMessage(error instanceof Error ? error.message : "Confirmation failed."); }
    finally { setBusy(false); }
  }
  return <main className="mx-auto flex min-h-dvh max-w-xl items-center px-5 py-12"><form onSubmit={confirm} className="w-full space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6"><p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">TGO DevStudio · Security confirmation</p><h1 className="text-2xl font-bold">Confirm sensitive operation</h1><p className="text-sm text-[var(--text-secondary)]">Review the operation requested from your account. Re-enter your account password to authorize it. This link is single-use and expires after 20 minutes.</p><label className="block text-sm font-medium">Authorized account password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} className="mt-2 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-4 py-3"/></label><button disabled={busy || !operationKey || !token} className="w-full rounded-xl bg-violet-600 px-4 py-3 font-semibold text-white disabled:opacity-50">{busy?"Confirming…":"Confirm and schedule operation"}</button>{message&&<p role="status" className="text-sm text-[var(--text-secondary)]">{message}</p>}</form></main>;
}
