"use client";

import { useEffect, useState } from "react";
import { Gauge, Save, RotateCcw } from "lucide-react";

type Portal = "public" | "admin" | "client" | "workforce";
type Durations = { topDurationMs: number; bottomDurationMs: number };

const DEFAULTS: Durations = { topDurationMs: 900, bottomDurationMs: 900 };

function speedLabel(duration: number) {
  if (duration <= 450) return "Very fast";
  if (duration <= 850) return "Fast";
  if (duration <= 1500) return "Balanced";
  if (duration <= 2800) return "Slow";
  return "Very slow";
}

function durationLabel(duration: number) {
  return `${(duration / 1000).toFixed(2).replace(/0+$/, "").replace(/\.$/, "")}s`;
}

export default function ScrollNavigationSettings({
  portal,
  title = "Scroll navigation speed",
  description = "Control the animation duration of the two floating page-navigation buttons. Lower durations move faster; higher durations move more slowly.",
}: {
  portal: Portal;
  title?: string;
  description?: string;
}) {
  const [values, setValues] = useState<Durations>(DEFAULTS);
  const [savedValues, setSavedValues] = useState<Durations>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/platform/experience-settings", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not load scroll settings.");
        return result;
      })
      .then((result) => {
        if (!active) return;
        const current = result.scrollNavigation?.[portal] || DEFAULTS;
        const next = {
          topDurationMs: Number(current.topDurationMs) || DEFAULTS.topDurationMs,
          bottomDurationMs: Number(current.bottomDurationMs) || DEFAULTS.bottomDurationMs,
        };
        setValues(next);
        setSavedValues(next);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load scroll settings.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [portal]);

  function change(field: keyof Durations, value: number) {
    setValues((current) => ({ ...current, [field]: value }));
    setMessage("");
    setError("");
  }

  async function save() {
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/platform/experience-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ portal, ...values }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save scroll settings.");
      setSavedValues(values);
      setMessage("Your site-wide scroll speeds have been saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save scroll settings.");
    } finally {
      setSaving(false);
    }
  }

  function reset() {
    setValues(DEFAULTS);
    setMessage("");
    setError("");
  }

  const changed =
    values.topDurationMs !== savedValues.topDurationMs ||
    values.bottomDurationMs !== savedValues.bottomDurationMs;

  const controls: Array<{ field: keyof Durations; label: string; help: string }> = [
    { field: "topDurationMs", label: "Back to top", help: "Controls the upward movement animation." },
    { field: "bottomDurationMs", label: "Go to bottom", help: "Controls the downward movement animation." },
  ];

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-sm sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-400/20 bg-cyan-400/[.08] text-cyan-300">
          <Gauge size={19} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">{title}</h2>
          <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">{description}</p>
        </div>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        {controls.map(({ field, label, help }) => (
          <div key={field} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor={`scroll-speed-${portal}-${field}`} className="text-sm font-semibold text-[var(--text-primary)]">
                {label}
              </label>
              <span className="rounded-full border border-cyan-400/20 bg-cyan-400/[.07] px-2.5 py-1 text-[11px] font-semibold text-cyan-300">
                {loading ? "Loading…" : `${speedLabel(values[field])} · ${durationLabel(values[field])}`}
              </span>
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">{help}</p>
            <input
              id={`scroll-speed-${portal}-${field}`}
              type="range"
              min={150}
              max={6000}
              step={50}
              value={values[field]}
              disabled={loading || saving}
              onChange={(event) => change(field, Number(event.target.value))}
              className="mt-5 w-full accent-cyan-400"
              aria-describedby={`scroll-speed-help-${portal}-${field}`}
            />
            <div id={`scroll-speed-help-${portal}-${field}`} className="mt-2 flex justify-between text-[10px] text-[var(--text-muted)]">
              <span>Faster · 0.15s</span>
              <span>Slower · 6.00s</span>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p aria-live="polite" className="min-h-5 text-xs">
          {error ? <span className="text-rose-400">{error}</span> : message ? <span className="text-emerald-400">{message}</span> : <span className="text-[var(--text-muted)]">Each direction has an independent speed setting.</span>}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={reset}
            disabled={loading || saving || (!changed && values.topDurationMs === DEFAULTS.topDurationMs && values.bottomDurationMs === DEFAULTS.bottomDurationMs)}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] disabled:opacity-40"
          >
            <RotateCcw size={14} /> Reset values
          </button>
          <button
            type="button"
            onClick={() => void save()}
            disabled={loading || saving || !changed}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-violet-950/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Save size={14} /> {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </div>
    </section>
  );
}
