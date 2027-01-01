"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { WandSparkles, LoaderCircle, X } from "lucide-react";

type Editable = HTMLTextAreaElement | HTMLInputElement | HTMLElement;
const subscribeToMount = () => () => undefined;
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

function isEditable(target: EventTarget | null): target is Editable {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLTextAreaElement) return !target.disabled && !target.readOnly;
  if (target instanceof HTMLInputElement) return !target.disabled && !target.readOnly && ["text", "search", "url", "tel", "email"].includes(target.type);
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

export default function GlobalAITextRefiner({ allowRememberPreference = true }: { allowRememberPreference?: boolean } = {}) {
  const pathname = usePathname();
  const isAuthenticationScreen = /(^|\/)(login|signup|forgot-password|reset-password|recover-2fa)(\/|$)/i.test(pathname || "");
  const [target, setTarget] = useState<Editable | null>(null);
  const [access, setAccess] = useState<{ available: boolean; isClient: boolean }>({ available: false, isClient: false });
  const [busy, setBusy] = useState(false);
  const requestController = useRef<AbortController | null>(null);
  const [notice, setNotice] = useState("");
  const mounted = useSyncExternalStore(subscribeToMount, getClientSnapshot, getServerSnapshot);
  const [qualityFeedback, setQualityFeedback] = useState<{ qualityStatus: "good" | "review"; issues: string[]; notes: string } | null>(null);
  const [reviewedText, setReviewedText] = useState("");
  const [refinementPrompt, setRefinementPrompt] = useState("");
  const [rememberPreference, setRememberPreference] = useState(true);
  const [keyboardInset, setKeyboardInset] = useState(0);
  const suppressFocusRef = useRef<Editable | null>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const updateInset = () => setKeyboardInset(Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop));
    updateInset();
    viewport.addEventListener("resize", updateInset);
    viewport.addEventListener("scroll", updateInset);
    window.addEventListener("resize", updateInset);
    return () => {
      viewport.removeEventListener("resize", updateInset);
      viewport.removeEventListener("scroll", updateInset);
      window.removeEventListener("resize", updateInset);
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/platform/ai-refine", { cache: "no-store" })
      .then(async response => response.ok ? response.json() : null)
      .then(result => { if (active) setAccess({ available: result?.available === true, isClient: result?.isClient === true }); })
      .catch(() => { if (active) setAccess({ available: false, isClient: false }); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!access.available) return;
    const onFocus = (event: FocusEvent) => {
      // Keep the original form field selected while the user edits the AI prompt
      // or clicks Draft/Refine inside this floating panel.
      if (event.target instanceof HTMLElement && event.target.closest("[data-tgo-ai-refiner]")) return;
      if (event.target === suppressFocusRef.current) { suppressFocusRef.current = null; return; }
      const next = isEditable(event.target) ? event.target : null;
      setTarget(next);
      setNotice("");
      setQualityFeedback(null);
      setReviewedText("");
    };
    const onInput = () => { setQualityFeedback(null); setReviewedText(""); };
    const onPointer = (event: PointerEvent) => {
      if (event.target instanceof HTMLElement && event.target.closest("[data-tgo-ai-refiner]")) return;
      if (!(event.target instanceof HTMLElement) || !event.target.closest("textarea,input,[contenteditable='true']")) setTarget(null);
    };
    document.addEventListener("focusin", onFocus);
    document.addEventListener("input", onInput);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("input", onInput);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [access.available]);

  async function runWriting(mode: "draft" | "refine") {
    if (!target || busy) return;
    const original = readText(target);
    if (mode === "refine" && original.trim().length < 3) { setNotice("Enter or paste some text first."); return; }
    if (mode === "draft" && refinementPrompt.trim().length < 3) { setNotice("Describe what you want AI to draft first."); return; }
    setBusy(true);
    setNotice("");
    const controller = new AbortController();
    requestController.current = controller;
    try {
      const response = await fetch("/api/platform/ai-refine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          text: mode === "draft" ? refinementPrompt : original,
          refinementPrompt: mode === "draft" ? "" : refinementPrompt,
          rememberPreference: mode === "draft" ? false : rememberPreference && allowRememberPreference && !access.isClient,
          context: target.getAttribute("aria-label") || target.getAttribute("placeholder") || target.getAttribute("name") || "",
        }),
        signal: controller.signal,
      });
      const result = await response.json();
      if (!response.ok || !result.refinedText) throw new Error(result.error || "Refinement failed.");
      if (!target.isConnected) throw new Error("The text field is no longer available. Focus it and try again.");
      writeText(target, result.refinedText);
      setQualityFeedback({
        qualityStatus: result.qualityStatus === "good" ? "good" : "review",
        issues: Array.isArray(result.issues) ? result.issues.map((item: unknown) => String(item).slice(0, 240)).slice(0, 5) : [],
        notes: String(result.notes || "").slice(0, 400),
      });
      setReviewedText(result.refinedText);
      setNotice(mode === "draft"
        ? "AI draft created. Review and edit it before sending or saving."
        : result.preferenceRemembered
          ? "Text refined. Your safe writing preference was remembered. Review before sending or saving."
          : "Text refined. Review it before sending or saving.");
    } catch (error) {
      if (!controller.signal.aborted) setNotice(error instanceof Error ? error.message : "Refinement failed.");
    } finally {
      if (requestController.current === controller) requestController.current = null;
      setBusy(false);
    }
  }

  function cancelRefinement() {
    requestController.current?.abort();
    requestController.current = null;
    setBusy(false);
    const restoreTarget = target;
    suppressFocusRef.current = restoreTarget;
    setTarget(null);
    if (restoreTarget?.isConnected) window.requestAnimationFrame(() => restoreTarget.focus({ preventScroll: true }));
    setNotice("");
    setQualityFeedback(null);
    setReviewedText("");
    setRefinementPrompt("");
  }

  if (!mounted || !access.available || !target || isAuthenticationScreen) return null;
  if (isAuthenticationScreen) return null;

  return createPortal(
    <div data-tgo-ai-refiner className="fixed right-3 z-[120] flex max-h-[min(70dvh,560px)] max-w-[min(92vw,360px)] flex-col items-end gap-2 overflow-y-auto overscroll-contain" style={{ bottom: `calc(${keyboardInset}px + env(safe-area-inset-bottom, 0px) + 12px)` }}>
      <div className="w-full rounded-xl border border-white/15 bg-slate-950 p-3 shadow-xl"><div className="flex items-center justify-between gap-3"><label className="block text-xs font-semibold text-slate-200" htmlFor="tgo-refinement-prompt">What should AI write or improve?</label><button type="button" onClick={cancelRefinement} aria-label="Cancel AI draft or refinement" title="Cancel" className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 text-slate-300 transition hover:bg-white/10 hover:text-white"><X size={16}/></button></div><textarea id="tgo-refinement-prompt" value={refinementPrompt} onChange={event => setRefinementPrompt(event.target.value)} placeholder="Draft: Describe the message or content you need. Refine: Explain the tone, length or improvements you want…" rows={3} maxLength={20000} className="mt-2 w-full resize-y rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"/>{allowRememberPreference && !access.isClient && <label className="mt-2 flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={rememberPreference} onChange={event => setRememberPreference(event.target.checked)} className="accent-cyan-400"/> Remember useful writing preferences from this instruction</label>}</div>
      {notice && <div role="status" className="max-w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-xs text-slate-100 shadow-xl">{notice}</div>}
      {qualityFeedback && target && readText(target) === reviewedText && <div role="status" className={"max-w-full rounded-xl border px-3 py-2 text-xs shadow-xl " + (qualityFeedback.qualityStatus === "good" ? "border-emerald-400/30 bg-emerald-950/90 text-emerald-100" : "border-amber-400/30 bg-amber-950/90 text-amber-100")}>
        <strong>{qualityFeedback.qualityStatus === "good" ? "AI writing check: no major issues detected." : "AI writing check: please review."}</strong>
        {qualityFeedback.issues.length > 0 && <p className="mt-1">{qualityFeedback.issues.join(" · ")}</p>}
        {qualityFeedback.notes && <p className="mt-1">{qualityFeedback.notes}</p>}
        <p className="mt-1 font-semibold">Human approval is still required before sending or saving.</p>
      </div>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={() => void runWriting("draft")} disabled={busy} className="inline-flex items-center gap-2 rounded-full border border-cyan-300/30 bg-slate-900 px-4 py-3 text-sm font-semibold text-cyan-100 shadow-xl transition hover:bg-slate-800 disabled:cursor-wait disabled:opacity-70">
          {busy ? <LoaderCircle size={17} className="animate-spin" /> : <WandSparkles size={17} />}
          Draft with AI
        </button>
        <button type="button" onClick={() => void runWriting("refine")} disabled={busy} className="inline-flex items-center gap-2 rounded-full border border-violet-300/30 bg-gradient-to-r from-violet-700 to-cyan-700 px-4 py-3 text-sm font-semibold text-white shadow-xl shadow-violet-950/40 transition hover:brightness-110 disabled:cursor-wait disabled:opacity-70">
          {busy ? <LoaderCircle size={17} className="animate-spin" /> : <WandSparkles size={17} />}
          Refine with AI
        </button>
      </div>
    </div>,
    document.body
  );
}
