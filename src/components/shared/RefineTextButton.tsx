"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";

export default function RefineTextButton({ value, onChange, context = "general business communication", className = "" }: {
  value: string;
  onChange: (value: string) => void;
  context?: string;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function refine() {
    if (!value.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/platform/ai-refine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: value, context }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not refine this text.");
      if (typeof data.refinedText !== "string" || !data.refinedText.trim()) throw new Error("The AI returned an empty refinement.");
      onChange(data.refinedText);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Text refinement failed.");
    } finally {
      setBusy(false);
    }
  }
  return <span className={"inline-flex flex-col items-end gap-1 " + className}>
    <button type="button" onClick={() => void refine()} disabled={busy || value.trim().length < 3}
      className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-violet-300/25 bg-violet-400/10 px-3 py-2 text-xs font-semibold text-violet-200 transition hover:bg-violet-400/20 disabled:cursor-not-allowed disabled:opacity-50">
      <Sparkles size={14} />{busy ? "Refining…" : "Refine with AI"}
    </button>
    {error && <span role="alert" className="max-w-xs text-right text-[10px] text-rose-300">{error}</span>}
  </span>;
}
