"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Check, Download, ShieldCheck, Smartphone, Sparkles, X } from "lucide-react";
import { consumeInstallPrompt, subscribeInstallPrompt, type InstallPromptEvent } from "@/components/shared/PWAInstallPromptCapture";
import { resolvePwaInstalledState } from "@/lib/pwa/install-state";

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export default function InstallPortalApp({ label = "Install app" }: { label?: string }) {
  const pathname = usePathname();
  const segments = (pathname || "").split("/");
  const appKey = segments.includes("client") ? "client" : segments.includes("workforce") ? "workforce" : segments.some((part) => ["admin", "command-deck"].includes(part)) ? "admin" : "public";
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    const standalone = isStandalone();
    let persistedInstalled = false;
    try { persistedInstalled = window.localStorage.getItem(`tgo-pwa-${appKey}-confirmed-installed`) === "1"; } catch {}
    setInstalled(resolvePwaInstalledState(standalone, persistedInstalled));
    const unsubscribe = subscribeInstallPrompt((event) => {
      if (event) {
        const isCurrentlyStandalone = isStandalone();
        if (!isCurrentlyStandalone) {
          try { window.localStorage.removeItem(`tgo-pwa-${appKey}-confirmed-installed`); } catch {}
        }
        setInstalled(resolvePwaInstalledState(isCurrentlyStandalone, false, true));
      }
      setPromptEvent(event);
    });
    const onInstalled = () => {
      try { window.localStorage.setItem(`tgo-pwa-${appKey}-confirmed-installed`, "1"); } catch {}
      setInstalled(true);
      setInstalling(false);
      setConfirmOpen(false);
      consumeInstallPrompt();
    };
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      unsubscribe();
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [appKey]);

  useEffect(() => {
    if (!installing) return;
    const timer = window.setInterval(() => {
      if (isStandalone()) {
        setInstalled(true);
        setInstalling(false);
      }
    }, 1200);
    return () => window.clearInterval(timer);
  }, [installing]);

  async function continueInstall() {
    if (!promptEvent || busy) return;
    setBusy(true);
    setConfirmOpen(false);
    setInstalling(true);
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome !== "accepted") setInstalling(false);
      // "accepted" is not proof of installation. Wait for appinstalled/standalone.
    } catch {
      setInstalling(false);
    } finally {
      consumeInstallPrompt();
      setPromptEvent(null);
      setBusy(false);
    }
  }

  if (installed) return <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300"><Check size={14}/> Installed</span>;

  return (
    <>
      <button type="button" onClick={() => setConfirmOpen(true)} disabled={!promptEvent || busy || installing} title={!promptEvent ? "Installation is not currently available in this browser." : label} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-cyan-300/25 bg-cyan-300/10 px-3 py-2 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-300/15 disabled:cursor-not-allowed disabled:opacity-50">
        <Download size={14}/>{installing ? "Finishing installation…" : busy ? "Opening installer…" : label}
      </button>

      {installing && <span role="status" className="ml-2 inline-flex items-center gap-1.5 text-xs text-cyan-200"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-300"/>Installation in progress</span>}

      {confirmOpen && promptEvent && (
        <div className="fixed inset-0 z-[220] flex items-center justify-center bg-[#030817]/75 px-4 py-6 backdrop-blur-md" onMouseDown={e => { if (e.target === e.currentTarget) setConfirmOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="tgo-portal-install-title" className="w-full max-w-md overflow-hidden rounded-[26px] border border-cyan-200/20 bg-[#0b1430] text-white shadow-[0_30px_100px_rgba(0,0,0,.65)]">
            <div className="relative border-b border-white/10 bg-gradient-to-br from-violet-600/25 via-[#101d43] to-cyan-500/10 px-6 pb-6 pt-7">
              <div className="flex items-start justify-between gap-4"><div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-200/20 bg-[#0a102a] text-cyan-200"><Smartphone size={27}/></div><button type="button" onClick={() => setConfirmOpen(false)} aria-label="Close installation details" className="rounded-full border border-white/10 p-2 text-slate-300 hover:bg-white/10"><X size={17}/></button></div>
              <p className="mt-5 text-[10px] font-bold tracking-[.22em] text-cyan-200">TGO DEVSTUDIO · DEVICE EXPERIENCE</p>
              <h2 id="tgo-portal-install-title" className="mt-2 text-2xl font-semibold tracking-tight">Install your TGO workspace.</h2>
              <p className="mt-2 text-sm leading-6 text-slate-300">A dedicated app-like experience with quicker access to your workspace.</p>
            </div>
            <div className="space-y-3 px-6 py-5">
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[.035] p-3"><Sparkles size={17} className="shrink-0 text-violet-300"/><span className="text-sm text-slate-200">A focused workspace with less browser clutter.</span></div>
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[.035] p-3"><ShieldCheck size={17} className="shrink-0 text-cyan-200"/><span className="text-sm text-slate-200">Your sign-in and device permissions remain protected.</span></div>
              <p className="text-xs leading-5 text-slate-400">Your browser or operating system controls the final installation confirmation. Websites cannot replace or customise that system-owned prompt.</p>
            </div>
            <div className="flex flex-col gap-2 border-t border-white/10 px-6 py-5 sm:flex-row">
              <button type="button" onClick={() => void continueInstall()} disabled={busy} className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-cyan-300 px-4 text-sm font-bold text-[#071126] hover:bg-cyan-200 disabled:opacity-60">{busy ? "Opening device installer…" : "Continue to install"} <Download size={16}/></button>
              <button type="button" onClick={() => setConfirmOpen(false)} className="min-h-12 rounded-xl border border-white/15 px-5 text-sm font-semibold text-slate-300 hover:bg-white/5">Not now</button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
