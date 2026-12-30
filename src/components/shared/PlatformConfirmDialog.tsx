"use client";

import { AlertTriangle, X } from "lucide-react";
import { createPortal } from "react-dom";

type Props = {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
};

export default function PlatformConfirmDialog({
  open, title, description, confirmLabel = "Confirm", cancelLabel = "Cancel",
  destructive = false, busy = false, onCancel, onConfirm,
}: Props) {
  if (!open) return null;
  return createPortal((
    <div className="fixed inset-0 z-[300] flex items-center justify-center overflow-y-auto bg-[#030817]/75 px-4 py-6 backdrop-blur-md" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onCancel(); }}>
      <section role="alertdialog" aria-modal="true" aria-labelledby="tgo-confirm-title" aria-describedby="tgo-confirm-description" className="my-auto max-h-[calc(100dvh-3rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-[#0b1430] text-white shadow-[0_30px_100px_rgba(0,0,0,.65)]">
        <div className="flex items-start gap-3 p-5 sm:p-6">
          <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${destructive ? "border-rose-400/25 bg-rose-400/10 text-rose-300" : "border-cyan-300/25 bg-cyan-300/10 text-cyan-200"}`}><AlertTriangle size={20}/></span>
          <div className="min-w-0 flex-1">
            <h2 id="tgo-confirm-title" className="text-base font-semibold">{title}</h2>
            <p id="tgo-confirm-description" className="mt-2 break-words text-sm leading-6 text-slate-300">{description}</p>
          </div>
          <button type="button" onClick={onCancel} disabled={busy} aria-label="Close confirmation" className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white disabled:opacity-40"><X size={17}/></button>
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-white/10 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
          <button type="button" onClick={onCancel} disabled={busy} className="min-h-11 rounded-xl border border-white/15 px-4 text-sm font-semibold text-slate-300 hover:bg-white/5 disabled:opacity-50">{cancelLabel}</button>
          <button type="button" onClick={() => void onConfirm()} disabled={busy} className={`min-h-11 rounded-xl px-5 text-sm font-bold disabled:cursor-wait disabled:opacity-60 ${destructive ? "bg-rose-500 text-white hover:bg-rose-400" : "bg-cyan-300 text-[#071126] hover:bg-cyan-200"}`}>{busy ? "Please wait…" : confirmLabel}</button>
        </div>
      </section>
    </div>
  ), document.body);
}
