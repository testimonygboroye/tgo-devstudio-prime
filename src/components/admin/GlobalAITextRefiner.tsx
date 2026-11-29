"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { WandSparkles, LoaderCircle } from "lucide-react";

type Editable = HTMLTextAreaElement | HTMLInputElement | HTMLElement;

function isEditable(target: EventTarget | null): target is Editable {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLTextAreaElement) return !target.disabled && !target.readOnly;
  if (target instanceof HTMLInputElement) return !target.disabled && !target.readOnly && ["text", "search", "url", "tel"].includes(target.type);
  return target.isContentEditable;
}

function readText(target: Editable) {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement ? target.value : target.innerText;
}

function writeText(target: Editable, value: string) {
  if (target instanceof HTMLTextAreaElement) {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    setter?.call(target, value);
  } else if (target instanceof HTMLInputElement) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(target, value);
  } else {
    target.innerText = value;
  }
  target.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertReplacementText", data: value }));
  target.dispatchEvent(new Event("change", { bubbles: true }));
}

export default function GlobalAITextRefiner() {
  const [target, setTarget] = useState<Editable | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const onFocus = (event: FocusEvent) => {
      const next = isEditable(event.target) ? event.target : null;
      setTarget(next);
      setNotice("");
    };
    const onPointer = (event: PointerEvent) => {
      if (event.target instanceof HTMLElement && event.target.closest("[data-tgo-ai-refiner]")) return;
      if (!(event.target instanceof HTMLElement) || !event.target.closest("textarea,input,[contenteditable='true']")) setTarget(null);
    };
    document.addEventListener("focusin", onFocus);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, []);

  async function refine() {
    if (!target || busy) return;
    const original = readText(target);
    if (original.trim().length < 3) { setNotice("Enter or paste some text first."); return; }
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/platform/ai-refine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: original, context: target.getAttribute("aria-label") || target.getAttribute("placeholder") || target.getAttribute("name") || "" })
      });
      const result = await response.json();
      if (!response.ok || !result.refinedText) throw new Error(result.error || "Refinement failed.");
      if (!target.isConnected) throw new Error("The text field is no longer available. Focus it and try again.");
      writeText(target, result.refinedText);
      const quality = result.qualityStatus === "good" ? "Writing check: no major issues detected." : "Writing check: manual review suggested.";
      const issues = Array.isArray(result.issues) ? result.issues.map((item: unknown) => String(item)).join(" · ") : "";
      const notes = typeof result.notes === "string" ? result.notes : "";
      setNotice([ "Text refined. Review it before sending or saving.", quality, issues, notes ].filter(Boolean).join(" "));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Refinement failed.");
    } finally {
      setBusy(false);
    }
  }

  if (!mounted || !target) return null;
  return createPortal(
    <div data-tgo-ai-refiner className="fixed bottom-5 right-5 z-[120] flex max-w-[min(92vw,360px)] flex-col items-end gap-2">
      {notice && <div role="status" className="max-w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-xs text-slate-100 shadow-xl">{notice}</div>}
      <button type="button" onClick={() => void refine()} disabled={busy} className="inline-flex items-center gap-2 rounded-full border border-violet-300/30 bg-gradient-to-r from-violet-700 to-cyan-700 px-4 py-3 text-sm font-semibold text-white shadow-xl shadow-violet-950/40 transition hover:brightness-110 disabled:cursor-wait disabled:opacity-70">
        {busy ? <LoaderCircle size={17} className="animate-spin" /> : <WandSparkles size={17} />}
        {busy ? "Refining…" : "Refine with AI"}
      </button>
    </div>,
    document.body
  );
}
