"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Check, Download, ShieldCheck, Smartphone, Sparkles, X } from "lucide-react";
import { canAdoptInstallPrompt, getPwaAppKey, isInstallPromptForApp, resolvePwaInstalledState, type PwaAppKey } from "@/lib/pwa/install-state";

export type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

let deferredPrompt: InstallPromptEvent | null = null;
let deferredPromptAppKey: PwaAppKey | null = null;
declare global { interface Window { __tgoDeferredInstallPrompt?: InstallPromptEvent | null; __tgoDeferredInstallPromptAppKey?: PwaAppKey | null } }
type InstallPromptSubscriber = { callback: (event: InstallPromptEvent | null) => void; appKey?: PwaAppKey };
const subscribers = new Set<InstallPromptSubscriber>();
function getPromptForApp(appKey?: PwaAppKey): InstallPromptEvent | null {
  if (!deferredPrompt) return null;
  if (!appKey) return deferredPrompt;
  const promptAppKey = deferredPromptAppKey ?? (typeof window !== "undefined" ? window.__tgoDeferredInstallPromptAppKey ?? null : null);
  return isInstallPromptForApp(promptAppKey, appKey) ? deferredPrompt : null;
}
function notifyPromptSubscribers() { subscribers.forEach(({ callback, appKey }) => callback(getPromptForApp(appKey))); }

export function getDeferredInstallPrompt() { return deferredPrompt; }

export function subscribeInstallPrompt(callback: (event: InstallPromptEvent | null) => void, appKey?: PwaAppKey) {
  const subscriber = { callback, appKey };
  subscribers.add(subscriber);
  callback(getPromptForApp(appKey));
  return () => { subscribers.delete(subscriber); };
}

export function consumeInstallPrompt() {
  deferredPrompt = null;
  deferredPromptAppKey = null;
  if (typeof window !== "undefined") {
    window.__tgoDeferredInstallPrompt = null;
    window.__tgoDeferredInstallPromptAppKey = null;
  }
  notifyPromptSubscribers();
}

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export default function PWAInstallPromptCapture() {
  const pathname = usePathname();
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [installToast, setInstallToast] = useState<"installing" | "installed" | null>(null);
  const toastTimer = useRef<number | null>(null);
  const flashInstallToast = useCallback((kind: "installing" | "installed") => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setInstallToast(kind);
    toastTimer.current = window.setTimeout(() => setInstallToast(null), 1800);
  }, []);
  const appKey = getPwaAppKey(pathname || "/");
  const appName = appKey === "admin" ? "TGO Admin" : appKey === "client" ? "TGO Client Portal" : appKey === "workforce" ? "TGO Workforce" : "TGO DevStudio";

  useEffect(() => {
    const standalone = isStandalone();
    let persistedInstalled = false;
    try { persistedInstalled = window.localStorage.getItem(`tgo-pwa-${appKey}-confirmed-installed`) === "1"; } catch {}
    setInstalled(resolvePwaInstalledState(standalone, persistedInstalled));
    const onPrompt = (event?: Event) => {
      const candidate = window.__tgoDeferredInstallPrompt || (event?.type === "beforeinstallprompt" ? event : null);
      if (!candidate) return;
      const isFreshOffer = event?.type === "tgo-beforeinstallprompt" || event?.type === "beforeinstallprompt";
      const existingPromptAppKey = window.__tgoDeferredInstallPromptAppKey ?? deferredPromptAppKey;
      if (!canAdoptInstallPrompt(existingPromptAppKey ?? null, appKey, Boolean(isFreshOffer))) {
        if (existingPromptAppKey && existingPromptAppKey !== appKey) {
          consumeInstallPrompt();
          setPromptEvent(null);
        }
        return;
      }
      deferredPrompt = candidate as InstallPromptEvent;
      deferredPromptAppKey = appKey;
      window.__tgoDeferredInstallPromptAppKey = appKey;
      if (!standalone) {
        try { window.localStorage.removeItem(`tgo-pwa-${appKey}-confirmed-installed`); } catch {}
      }
      setInstalled(resolvePwaInstalledState(standalone, false, true));
      window.__tgoDeferredInstallPrompt = deferredPrompt;
      notifyPromptSubscribers();
      setPromptEvent(deferredPrompt);
    };
    const onInstalled = () => {
      try { window.localStorage.setItem(`tgo-pwa-${appKey}-confirmed-installed`, "1"); } catch {}
      setInstalled(true);
      setInstalling(false);
      setConfirmationOpen(false);
      setVisible(false);
      flashInstallToast("installed");
      consumeInstallPrompt();
    };
    window.addEventListener("tgo-beforeinstallprompt", onPrompt);
    if (window.__tgoDeferredInstallPrompt) onPrompt();
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("tgo-beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, [appKey, flashInstallToast]);

  useEffect(() => {
    if (deferredPromptAppKey && deferredPromptAppKey !== appKey) {
      consumeInstallPrompt();
      setPromptEvent(null);
    }
    setVisible(false);
    if (!promptEvent || isStandalone()) return;
    if (/\/(login|signup|forgot-password|reset-password)(\/|$)/.test(pathname || "")) return;
    const storageKey = `tgo-pwa-${appKey}-remind-after`;
    let remindAfter = 0;
    try { remindAfter = Number(window.localStorage.getItem(storageKey) || 0); } catch {}
    if (Date.now() < remindAfter) return;
    const delay = window.setTimeout(() => {
      setVisible(true);
      try { window.localStorage.setItem(storageKey, String(Date.now() + 7 * 24 * 60 * 60 * 1000)); } catch {}
    }, 5000);
    return () => window.clearTimeout(delay);
  }, [appKey, pathname, promptEvent]);

  useEffect(() => {
    if (!installing) return;
    const timer = window.setInterval(() => {
      if (isStandalone()) {
        setInstalled(true);
        setInstalling(false);
        setVisible(false);
        flashInstallToast("installed");
      }
    }, 1200);
    return () => window.clearInterval(timer);
  }, [installing, flashInstallToast]);

  async function continueInstall() {
    if (!promptEvent || busy) return;
    setBusy(true);
    setConfirmationOpen(false);
    setInstalling(true);
    flashInstallToast("installing");
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === "accepted") {
        // Acceptance means the browser accepted the request, not that installation finished.
        // Only appinstalled (or standalone display mode) may switch the UI to Installed.
        setInstalling(true);
        setVisible(false);
      } else {
        setInstalling(false);
      }
    } catch {
      setInstalling(false);
    } finally {
      consumeInstallPrompt();
      setPromptEvent(null);
      setBusy(false);
    }
  }

  function dismiss() {
    setVisible(false);
    try {
      window.localStorage.setItem(`tgo-pwa-${appKey}-remind-after`, String(Date.now() + 7 * 24 * 60 * 60 * 1000));
    } catch {}
  }

  return (
    <>
      {visible && !installed && !installing && promptEvent && (
        <aside role="dialog" aria-label={`Install ${appName}`} className="fixed bottom-4 left-1/2 z-[120] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-2xl border border-cyan-300/20 bg-[#0b1430]/95 p-3.5 text-white shadow-[0_16px_50px_rgba(0,0,0,.38)] backdrop-blur-xl">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-300/10 text-cyan-200"><Download size={18}/></span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Install {appName}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-300">A more focused, app-like way to access your TGO workspace.</p>
              <div className="mt-3 flex items-center gap-2">
                <button type="button" onClick={() => setConfirmationOpen(true)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-cyan-300 px-3 py-2 text-xs font-bold text-[#071126] hover:bg-cyan-200"><Check size={14}/> Install app</button>
                <button type="button" onClick={dismiss} className="min-h-9 rounded-lg px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/5">Not now</button>
              </div>
            </div>
            <button type="button" onClick={dismiss} aria-label="Close install reminder" className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"><X size={15}/></button>
          </div>
        </aside>
      )}

      {installToast && (
        <div role="status" aria-live="polite" className={`pointer-events-none fixed bottom-4 left-1/2 z-[120] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold shadow-xl backdrop-blur-xl ${installToast === "installed" ? "border-emerald-300/25 bg-[#0b1430]/95 text-emerald-200" : "border-cyan-300/25 bg-[#0b1430]/95 text-cyan-100"}`}>
          {installToast === "installed" ? <Check size={16}/> : <Download size={16}/>}
          <span className="whitespace-nowrap">{installToast === "installed" ? `${appName} installed` : `${appName} is installing`}</span>
        </div>
      )}

      {confirmationOpen && promptEvent && !installed && (
        <div className="fixed inset-0 z-[220] flex items-center justify-center bg-[#030817]/75 px-4 py-6 backdrop-blur-md" onMouseDown={(e) => { if (e.target === e.currentTarget) setConfirmationOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="tgo-install-title" className="w-full max-w-md overflow-hidden rounded-[26px] border border-cyan-200/20 bg-[#0b1430] text-white shadow-[0_30px_100px_rgba(0,0,0,.65)]">
            <div className="relative overflow-hidden border-b border-white/10 bg-gradient-to-br from-violet-600/25 via-[#101d43] to-cyan-500/10 px-6 pb-6 pt-7">
              <div className="absolute -right-12 -top-16 h-48 w-48 rounded-full bg-cyan-300/10 blur-3xl"/>
              <div className="relative flex items-start justify-between gap-4">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-200/20 bg-[#0a102a] text-cyan-200 shadow-lg"><Smartphone size={27}/></div>
                <button type="button" onClick={() => setConfirmationOpen(false)} aria-label="Close installation details" className="rounded-full border border-white/10 p-2 text-slate-300 hover:bg-white/10"><X size={17}/></button>
              </div>
              <p className="relative mt-5 text-[10px] font-bold tracking-[.22em] text-cyan-200">TGO DEVSTUDIO · DEVICE EXPERIENCE</p>
              <h2 id="tgo-install-title" className="relative mt-2 text-2xl font-semibold tracking-tight">Make {appName} part of your device.</h2>
              <p className="relative mt-2 text-sm leading-6 text-slate-300">Install the official TGO experience for quicker access and a clean, dedicated app window.</p>
            </div>
            <div className="space-y-3 px-6 py-5">
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[.035] p-3"><Sparkles size={17} className="shrink-0 text-violet-300"/><span className="text-sm text-slate-200">A focused experience with less browser clutter.</span></div>
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[.035] p-3"><ShieldCheck size={17} className="shrink-0 text-cyan-200"/><span className="text-sm text-slate-200">Your existing account and device access rules stay in place.</span></div>
              <p className="text-xs leading-5 text-slate-400">This is TGO DevStudio’s own installation confirmation. When you continue, your browser securely completes the installation on this device.</p>
            </div>
            <div className="flex flex-col gap-2 border-t border-white/10 px-6 py-5 sm:flex-row">
              <button type="button" onClick={() => void continueInstall()} disabled={busy} className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-cyan-300 px-4 text-sm font-bold text-[#071126] hover:bg-cyan-200 disabled:opacity-60">{busy ? "Opening device installer…" : "Continue to install"} <Download size={16}/></button>
              <button type="button" onClick={() => setConfirmationOpen(false)} className="min-h-12 rounded-xl border border-white/15 px-5 text-sm font-semibold text-slate-300 hover:bg-white/5">Not now</button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
