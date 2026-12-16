"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import PlatformConfirmDialog from "@/components/shared/PlatformConfirmDialog";
import PlatformConfirmDialog from "@/components/shared/PlatformConfirmDialog";

export default function ClientSignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  async function signOut() {
    if (busy) return;
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setConfirmOpen(false);
      setConfirmOpen(false);
      router.replace("/client/login");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }
  return <><button type="button" onClick={() => setConfirmOpen(true)} disabled={busy} className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-50"><LogOut size={14}/><span className="hidden sm:inline">{busy ? "Signing out…" : "Sign out"}</span></button><PlatformConfirmDialog open={confirmOpen} title="Sign out of your client portal?" description="You will need to sign in again to access your client workspace." confirmLabel="Sign out" destructive busy={busy} onCancel={() => setConfirmOpen(false)} onConfirm={signOut}/></>;
}
