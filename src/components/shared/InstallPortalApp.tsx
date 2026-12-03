"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Download } from "lucide-react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

export default function InstallPortalApp({ label = "Install app" }: { label?: string }) {
  const promptEvent = useRef<InstallPromptEvent | null>(null);
  const [available, setAvailable] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const isStandalone = () =>
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;

    setInstalled(isStandalone());
    const onPrompt = (event: Event) => {
      event.preventDefault();
      promptEvent.current = event as InstallPromptEvent;
      setAvailable(true);
    };
    const onInstalled = () => {
      setInstalled(true);
      setAvailable(false);
      promptEvent.current = null;
    };

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function install() {
    const event = promptEvent.current;
    if (!event || busy) return;
    setBusy(true);
    try {
      await event.prompt();
      const choice = await event.userChoice;
      if (choice.outcome === "accepted") setInstalled(true);
    } finally {
      promptEvent.current = null;
      setAvailable(false);
      setBusy(false);
    }
  }

  if (installed) return <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300"><Check size={14}/> Installed</span>;

  return <button type="button" onClick={() => void install()} disabled={!available || busy} title={!available ? "Installation is not currently available in this browser." : label} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-cyan-300/25 bg-cyan-300/10 px-3 py-2 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-300/15 disabled:cursor-not-allowed disabled:opacity-50"><Download size={14}/>{busy ? "Opening installer…" : label}</button>;
}
