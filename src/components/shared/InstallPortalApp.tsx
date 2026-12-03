"use client";

import { useEffect, useState } from "react";
import { Check, Download } from "lucide-react";
import { consumeInstallPrompt, subscribeInstallPrompt, type InstallPromptEvent } from "@/components/shared/PWAInstallPromptCapture";

export default function InstallPortalApp({ label = "Install app" }: { label?: string }) {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setInstalled(standalone);
    const unsubscribe = subscribeInstallPrompt(setPromptEvent);
    const onInstalled = () => setInstalled(true);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      unsubscribe();
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function install() {
    if (!promptEvent || busy) return;
    setBusy(true);
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === "accepted") setInstalled(true);
    } finally {
      consumeInstallPrompt();
      setBusy(false);
    }
  }

  if (installed) return <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300"><Check size={14}/> Installed</span>;
  return <button type="button" onClick={() => void install()} disabled={!promptEvent || busy} title={!promptEvent ? "Installation is not currently available in this browser." : label} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-cyan-300/25 bg-cyan-300/10 px-3 py-2 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-300/15 disabled:cursor-not-allowed disabled:opacity-50"><Download size={14}/>{busy ? "Opening installer…" : label}</button>;
}
