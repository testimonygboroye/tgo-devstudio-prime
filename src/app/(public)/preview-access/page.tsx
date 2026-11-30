"use client";

import { FormEvent, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowRight, KeyRound, ShieldCheck } from "lucide-react";

export default function PreviewAccessPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [accessKey, setAccessKey] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);

    try {
      const response = await fetch("/api/prelaunch-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessKey }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Access could not be verified. Check the key and try again.");
        return;
      }

      const requestedPath = searchParams.get("next") || "/";
      const safePath = requestedPath.startsWith("/") && !requestedPath.startsWith("//") && !requestedPath.startsWith("/preview-access")
        ? requestedPath
        : "/";
      router.replace(safePath);
      router.refresh();
    } catch {
      setError("The access service could not be reached. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#080d22] px-5 py-12 text-white flex items-center justify-center">
      <div className="w-full max-w-md">
        <Link href="/prelaunch" className="text-xs tracking-[.22em] text-cyan-300">TGO DEVSTUDIO</Link>
        <div className="mt-8 border border-white/10 bg-white/[.035] p-7 sm:p-9 shadow-2xl shadow-black/30">
          <div className="mb-6 flex h-12 w-12 items-center justify-center border border-violet-400/30 bg-violet-500/10 text-cyan-300"><ShieldCheck size={23}/></div>
          <p className="text-[10px] tracking-[.22em] text-cyan-300">PRIVATE SITE PREVIEW</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">Founder access</h1>
          <p className="mt-3 text-sm leading-6 text-slate-300">Enter your private preview key to access the working TGO DevStudio website while the public sees the prelaunch experience.</p>
          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            <label htmlFor="preview-key" className="block text-xs font-medium text-slate-200">Private access key</label>
            <div className="flex items-center gap-3 border border-white/15 bg-black/20 px-4">
              <KeyRound size={17} className="shrink-0 text-slate-400"/>
              <input id="preview-key" type="password" autoComplete="current-password" required value={accessKey} onChange={(event)=>setAccessKey(event.target.value)} className="min-h-12 w-full bg-transparent text-sm outline-none placeholder:text-slate-500" placeholder="Enter your access key"/>
            </div>
            {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
            <button type="submit" disabled={busy || !accessKey} className="flex min-h-12 w-full items-center justify-center gap-2 bg-violet-600 px-5 text-sm font-semibold transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50">
              {busy ? "Verifying access…" : "Open private preview"} {!busy && <ArrowRight size={16}/>}
            </button>
          </form>
          <p className="mt-6 text-[11px] leading-5 text-slate-500">This access is private to authorised reviewers. The public prelaunch page remains available to everyone else.</p>
        </div>
        <p className="mt-5 text-center text-xs text-slate-500"> <Link href="/prelaunch" className="hover:text-white">Return to public prelaunch page</Link></p>
      </div>
    </main>
  );
}
