"use client";

import { useEffect, useState } from "react";
import { Download, Check } from "lucide-react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

export default function InstallPortalApp({ label = "Install app" }: { label?: string }) {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [help, setHelp] = useState(false);
  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setInstalled(standalone);
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as InstallPromptEvent);
    };
    const onInstalled = () => { setInstalled(true); setPromptEvent(null); setHelp(false); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  if (installed) return <span className="inline-flex items-center gap-1.5 text-xs text-cyan-300"><Check size={14}/> App installed</span>;
  async function install() {
    if (!promptEvent) { setHelp((value) => !value); return; }
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === "accepted") setInstalled(true);
    setPromptEvent(null);
  }
  return <span className="relative inline-flex flex-col items-end">
    <button type="button" onClick={() => void install()} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-cyan-300/25 bg-cyan-300/10 px-3 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-300/15" aria-expanded={help}>
      <Download size={14}/>{label}
    </button>
    {help && <span role="status" className="absolute right-0 top-full z-[80] mt-2 w-64 rounded-xl border border-white/15 bg-[#101a35] p-3 text-left text-xs leading-5 text-slate-200 shadow-xl">
      {promptEvent ? "Tap Install app to add this TGO portal to your home screen." : "In Chrome, open the ⋮ menu and choose Install app or Add to Home screen. On iPhone/iPad, use Share → Add to Home Screen."}
    </span>}
  </span>;
}
