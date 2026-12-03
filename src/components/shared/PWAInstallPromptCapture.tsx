"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Check, Download, X } from "lucide-react";

export type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

let deferredPrompt: InstallPromptEvent | null = null;
let deferredPromptAppKey: string | null = null;
declare global { interface Window { __tgoDeferredInstallPrompt?: InstallPromptEvent | null } }
const subscribers = new Set<(event: InstallPromptEvent | null) => void>();

export function getDeferredInstallPrompt() {
  return deferredPrompt;
}

export function subscribeInstallPrompt(callback: (event: InstallPromptEvent | null) => void) {
  subscribers.add(callback);
  callback(deferredPrompt);
  return () => { subscribers.delete(callback); };
}

export function consumeInstallPrompt() {
  deferredPrompt = null;
  deferredPromptAppKey = null;
  if (typeof window !== "undefined") window.__tgoDeferredInstallPrompt = null;
  subscribers.forEach((callback) => callback(null));
}

function getAppKey(pathname: string) {
  if (/\/(client)(\/|$)/.test(pathname)) return "client";
  if (/\/(workforce)(\/|$)/.test(pathname)) return "workforce";
  if (/\/(admin|control-panel|studio-admin)(\/|$)/.test(pathname)) return "admin";
  return "public";
}

export default function PWAInstallPromptCapture() {
  const pathname = usePathname();
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [installed, setInstalled] = useState(false);
  const appKey = getAppKey(pathname || "/");
  const appName = appKey === "admin" ? "TGO Admin" : appKey === "client" ? "TGO Client Portal" : appKey === "workforce" ? "TGO Workforce" : "TGO DevStudio";

  useEffect(() => {
    const onPrompt = (event?: Event) => {
      const candidate = window.__tgoDeferredInstallPrompt || (event?.type === "beforeinstallprompt" ? event : null);
      if (!candidate) return;
      deferredPrompt = candidate as InstallPromptEvent;
      deferredPromptAppKey = appKey;
      window.__tgoDeferredInstallPrompt = deferredPrompt;
      subscribers.forEach((callback) => callback(deferredPrompt));
      setPromptEvent(deferredPrompt);
    };
    const onInstalled = () => {
      try { window.localStorage.setItem(`tgo-pwa-${appKey}-installed`, "1"); } catch {}
      setInstalled(true);
      setVisible(false);
      consumeInstallPrompt();
    };
    window.addEventListener("tgo-beforeinstallprompt", onPrompt);
    if (window.__tgoDeferredInstallPrompt) onPrompt();
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("tgo-beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [appKey]);

  useEffect(() => {
    if (deferredPromptAppKey && deferredPromptAppKey !== appKey) {
      consumeInstallPrompt();
      setPromptEvent(null);
    }
    setVisible(false);
    setInstalled(false);
    if (!promptEvent) return;
    const isStandalone = window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    let alreadyInstalled = isStandalone;
    try {
      alreadyInstalled = alreadyInstalled || window.localStorage.getItem(`tgo-pwa-${appKey}-installed`) === "1";
    } catch {}
    if (alreadyInstalled) {
      setInstalled(true);
      return;
    }
    if (/\/(login|signup|forgot-password|reset-password)(\/|$)/.test(pathname || "")) return;
    const storageKey = `tgo-pwa-${appKey}-remind-after`;
    let remindAfter = 0;
    try { remindAfter = Number(window.localStorage.getItem(storageKey) || 0); } catch {}
    if (Date.now() < remindAfter) return;
    const delay = window.setTimeout(() => {
      setVisible(true);
      try {
        window.localStorage.setItem(storageKey, String(Date.now() + 7 * 24 * 60 * 60 * 1000));
      } catch {}
    }, 5000);
    return () => window.clearTimeout(delay);
  }, [appKey, pathname, promptEvent]);

  async function install() {
    if (!promptEvent || busy) return;
    setBusy(true);
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === "accepted") {
        try { window.localStorage.setItem(`tgo-pwa-${appKey}-installed`, "1"); } catch {}
        setInstalled(true);
        setVisible(false);
      }
    } finally {
      consumeInstallPrompt();
      setPromptEvent(null);
      setBusy(false);
    }
  }

  function dismiss() {
    setVisible(false);
    try {
      window.localStorage.setItem(
        `tgo-pwa-${appKey}-remind-after`,
        String(Date.now() + 7 * 24 * 60 * 60 * 1000),
      );
    } catch {}
  }

  if (!visible || installed || !promptEvent) return null;

  return (
    <aside
      role="dialog"
      aria-label={`Install ${appName}`}
      className="fixed bottom-4 left-1/2 z-[120] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-2xl border border-cyan-300/20 bg-[#0b1430]/95 p-3.5 text-white shadow-[0_16px_50px_rgba(0,0,0,.38)] backdrop-blur-xl"
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-300/10 text-cyan-200">
          <Download size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Install {appName}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-300">Add this app to your device for a quicker, app-like experience.</p>
          <div className="mt-3 flex items-center gap-2">
            <button type="button" onClick={() => void install()} disabled={busy} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-cyan-300 px-3 py-2 text-xs font-bold text-[#071126] transition hover:bg-cyan-200 disabled:opacity-60">
              {busy ? "Opening…" : <><Check size={14}/> Install app</>}
            </button>
            <button type="button" onClick={dismiss} className="min-h-9 rounded-lg px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/5">Not now</button>
          </div>
        </div>
        <button type="button" onClick={dismiss} aria-label="Close install reminder" className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white">
          <X size={15}/>
        </button>
      </div>
    </aside>
  );
}
