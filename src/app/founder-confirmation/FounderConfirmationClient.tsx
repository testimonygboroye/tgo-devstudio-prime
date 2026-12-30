"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
export default function FounderConfirmationClient() {
  const params = useSearchParams();
  const operationKey = params.get("operation") || "";
  const token = params.get("token") || "";
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [confirmationPhrase,setConfirmationPhrase] = useState("");
  const [credentialsStep,setCredentialsStep] = useState(false);
  const [decision,setDecision] = useState<"approve"|"reject">("approve");
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const [details,setDetails] = useState<{kind:string;executeAt:string;accountCount?:number;confirmationPhrase?:string}|null>(null);
  const [loading,setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    fetch(`/api/founder/operations/confirm?operation=${encodeURIComponent(operationKey)}&token=${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async response => { const result = await response.json(); if (!response.ok) throw new Error(result.error || "Confirmation link is invalid."); if (active) setDetails(result.operation); })
      .catch(error => { if (active) setMessage(error instanceof Error ? error.message : "Confirmation link could not be verified."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [operationKey, token]);
  async function confirm(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/founder/operations/confirm", { method:"POST", headers:{"Content-Type":"application/json"}, credentials:"same-origin", body:JSON.stringify({operationKey,token,email,password,confirmationPhrase,action:decision}) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Confirmation failed.");
      const completed = result.status === "executed";
      setMessage(result.status === "rejected" ? "The request was rejected. No change was executed." : completed ? "Confirmed successfully. The operation has completed. Redirecting you to the updated control page…" : "Confirmed successfully. The operation is scheduled. Redirecting you to Scheduled Operations…");
      setEmail(""); setPassword(""); setConfirmationPhrase("");
      if (typeof result.redirectTo === "string" && result.redirectTo.startsWith("/")) window.setTimeout(() => window.location.assign(result.redirectTo), 1800);
    } catch(error) { setMessage(error instanceof Error ? error.message : "Confirmation failed."); }
    finally { setBusy(false); }
  }
  return <main className="mx-auto flex min-h-dvh max-w-xl items-center px-5 py-12"><form data-founder-confirmation onSubmit={confirm} className="w-full space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6"><p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">TGO DevStudio · Security confirmation</p><h1 className="text-2xl font-bold">Confirm sensitive operation</h1><p className="text-sm text-[var(--text-secondary)]">This dedicated confirmation is restricted to the Founder account. Enter Founder credentials and the exact operation phrase. The link is single-use and expires after 20 minutes.</p>{loading ? <p className="rounded-xl bg-[var(--bg-surface-2)] p-3 text-sm">Verifying confirmation link…</p> : details ? <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-4"><p className="text-xs uppercase tracking-wider text-[var(--text-muted)]">Operation</p><p className="mt-1 font-semibold capitalize">{details.kind.replaceAll("_"," ")}</p><p className="mt-2 text-sm text-[var(--text-secondary)]">Execution: {new Date(details.executeAt).toLocaleString()}</p>{typeof details.accountCount === "number" ? <p className="mt-1 text-sm text-[var(--text-secondary)]">Selected accounts: {details.accountCount}</p> : null}<p className="mt-3 text-xs uppercase tracking-wider text-[var(--text-muted)]">Required phrase</p><p className="mt-1 font-mono text-sm font-bold">{details.confirmationPhrase}</p></div> : null}{!credentialsStep ? <><label className="block text-sm font-medium">Founder email<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} className="mt-2 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-4 py-3"/></label><label className="block text-sm font-medium">Founder password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} className="mt-2 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-4 py-3"/></label><button type="button" disabled={!email.includes("@") || !password || loading || !details} onClick={()=>setCredentialsStep(true)} className="w-full rounded-xl border border-[var(--border-subtle)] px-4 py-3 font-semibold">Continue to operation confirmation</button></> : <><label className="block text-sm font-medium">Confirmation phrase<input required autoComplete="off" value={confirmationPhrase} onChange={e=>setConfirmationPhrase(e.target.value.toUpperCase())} placeholder={details?.confirmationPhrase || "Enter the exact phrase shown for this operation"} className="mt-2 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-4 py-3 uppercase"/></label><button type="button" onClick={()=>setCredentialsStep(false)} className="text-sm underline">Back to Founder sign-in</button></>}<button disabled={busy || loading || !details || !operationKey || !token || !credentialsStep} className="w-full rounded-xl bg-violet-600 px-4 py-3 font-semibold text-white disabled:opacity-50">{busy?"Processing…":"Approve operation"}</button>{credentialsStep&&<button type="button" disabled={busy || loading || !details} onClick={()=>{setDecision("reject");window.setTimeout(()=>document.querySelector<HTMLFormElement>("form[data-founder-confirmation]")?.requestSubmit(),0);}} className="w-full rounded-xl border border-red-400/40 px-4 py-3 font-semibold text-red-300 disabled:opacity-50">Reject operation</button>}{message&&<p role="status" className="text-sm text-[var(--text-secondary)]">{message}</p>}</form></main>;
}
