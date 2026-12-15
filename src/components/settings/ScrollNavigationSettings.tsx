"use client";

import { useEffect, useState } from "react";
import { Gauge, Save, RotateCcw } from "lucide-react";

type Portal = "public" | "admin" | "client" | "workforce";
type Durations = { topDurationMs: number; bottomDurationMs: number };

const DEFAULTS: Durations = { topDurationMs: 700, bottomDurationMs: 700 };
type SettingsSnapshot = { scrollNavigation?: Partial<Record<Portal, Partial<Durations>>> };
let settingsSnapshot: SettingsSnapshot | null = null;
let settingsSnapshotAt = 0;
let settingsRequest: Promise<SettingsSnapshot> | null = null;

function loadSettingsSnapshot(): Promise<SettingsSnapshot> {
  if (settingsSnapshot && Date.now() - settingsSnapshotAt < 30_000) {
    return Promise.resolve(settingsSnapshot);
  }
  if (settingsRequest) return settingsRequest;
  settingsRequest = fetch("/api/platform/experience-settings", { cache: "no-store" })
    .then(async (response) => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load scroll settings.");
      const snapshot = result as SettingsSnapshot;
      settingsSnapshot = snapshot;
      settingsSnapshotAt = Date.now();
      return snapshot;
    })
    .finally(() => { settingsRequest = null; });
  return settingsRequest;
}

function speedLabel(duration: number) {
  if (duration <= 300) return "Very fast";
  if (duration <= 650) return "Fast";
  if (duration <= 1300) return "Balanced";
  if (duration <= 2600) return "Slow";
  return "Very slow";
}

function durationLabel(duration: number) {
  return `${(duration / 1000).toFixed(2).replace(/0+$/, "").replace(/\.$/, "")}s`;
}

export default function ScrollNavigationSettings({
  portal,
  title = "Scroll navigation speed",
  description = "Control the animation duration of the two floating page-navigation buttons. Lower durations move faster; higher durations move more slowly.",
  canEdit = true,
}: {
  portal: Portal;
  title?: string;
  description?: string;
  canEdit?: boolean;
}) {
  const [values, setValues] = useState<Durations>(DEFAULTS);
  const [savedValues, setSavedValues] = useState<Durations>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    loadSettingsSnapshot()
      .then((result) => {
        if (!active) return;
        const current = result.scrollNavigation?.[portal] || DEFAULTS;
        const next = {
          topDurationMs: Math.min(5000, Math.max(150, Number(current.topDurationMs) || DEFAULTS.topDurationMs)),
          bottomDurationMs: Math.min(5000, Math.max(150, Number(current.bottomDurationMs) || DEFAULTS.bottomDurationMs)),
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
      const saved = result.settings as Durations;
      setValues(saved);
      setSavedValues(saved);
      settingsSnapshot = {
        ...(settingsSnapshot || {}),
        scrollNavigation: { ...(settingsSnapshot?.scrollNavigation || {}), [portal]: saved },
      };
      settingsSnapshotAt = Date.now();
      window.dispatchEvent(new CustomEvent("tgo:scroll-settings-updated", { detail: { portal, settings: saved } }));
      setMessage("Your site-specific scroll speeds have been saved.");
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
    <section className="tgo-scroll-settings rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)]">
          <Gauge size={19} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">{title}</h2>
          <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">{description}</p>
        </div>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        {controls.map(({ field, label, help }) => (
          <div key={field} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor={`scroll-speed-${portal}-${field}`} className="text-sm font-semibold text-[var(--text-primary)]">
                {label}
              </label>
              <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 py-1 text-[10px] font-semibold text-[var(--text-secondary)]">
                {loading ? "Loading…" : `${speedLabel(values[field])} · ${durationLabel(values[field])}`}
              </span>
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">{help}</p>
            <input
              id={`scroll-speed-${portal}-${field}`}
              type="range"
              min={150}
              max={5000}
              step={50}
              value={values[field]}
              disabled={loading || saving || !canEdit}
              onChange={(event) => change(field, Number(event.target.value))}
              className="mt-5 w-full accent-violet-500"
              aria-describedby={`scroll-speed-help-${portal}-${field}`}
            />
            <div id={`scroll-speed-help-${portal}-${field}`} className="mt-2 flex justify-between text-[10px] text-[var(--text-muted)]">
              <span>Faster · 0.15s</span>
              <span>Slower · 5.00s</span>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p aria-live="polite" className="min-h-5 text-xs">
          {error ? <span className="text-rose-400">{error}</span> : message ? <span className="text-emerald-400">{message}</span> : !canEdit ? <span className="text-[var(--text-muted)]">This shared portal setting is managed by the founder in Admin Settings.</span> : <span className="text-[var(--text-muted)]">Each direction has an independent speed setting.</span>}
        </p>
        {canEdit && <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={reset}
            disabled={loading || saving || (!changed && values.topDurationMs === DEFAULTS.topDurationMs && values.bottomDurationMs === DEFAULTS.bottomDurationMs)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] disabled:opacity-40"
          >
            <RotateCcw size={14} /> Reset values
          </button>
          <button
            type="button"
            onClick={() => void save()}
            disabled={loading || saving || !changed}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[var(--accent-primary)] bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Save size={14} /> {saving ? "Saving…" : "Save changes"}
          </button>
        </div>}
      </div>
    </section>
  );
}
