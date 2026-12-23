"use client";

import { useState, useEffect } from "react";
import { uploadMediaDirect } from "@/lib/client/uploadMedia";

const FIELD_GROUPS = [
  {
    title: "Hero Section",
    fields: [
      { key: "heroHeadline", label: "Headline", type: "input" },
      { key: "heroBackgroundImage", label: "Desktop hero artwork URL", type: "input" },
      { key: "heroTabletBackgroundImage", label: "Tablet hero artwork URL", type: "input" },
      { key: "heroMobileBackgroundImage", label: "Mobile hero artwork URL", type: "input" },
      { key: "heroDesktopImagePosition", label: "Desktop crop position (e.g. 50% 50%)", type: "input" },
      { key: "heroTabletImagePosition", label: "Tablet crop position (e.g. 50% 50%)", type: "input" },
      { key: "heroMobileImagePosition", label: "Mobile crop position (e.g. 50% 50%)", type: "input" },
      { key: "heroBackgroundOpacity", label: "Hero artwork visibility", type: "range" },
      { key: "heroSubheadline", label: "Subheadline", type: "textarea" },
      { key: "primaryCtaLabel", label: "Primary Button Text", type: "input" },
      { key: "primaryCtaHref", label: "Primary Button Link", type: "input" },
      { key: "secondaryCtaLabel", label: "Secondary Button Text", type: "input" },
      { key: "secondaryCtaHref", label: "Secondary Button Link", type: "input" },
    ],
  },
  {
    title: "Case Studies Section",
    fields: [
      { key: "caseStudiesLabel", label: "Small Label (above heading)", type: "input" },
      { key: "caseStudiesHeading", label: "Section Heading", type: "input" },
    ],
  },
  {
    title: "Services Section",
    fields: [
      { key: "servicesLabel", label: "Small Label", type: "input" },
      { key: "servicesHeading", label: "Section Heading", type: "input" },
    ],
  },
  {
    title: "Process Section",
    fields: [
      { key: "processLabel", label: "Small Label", type: "input" },
      { key: "processHeading", label: "Section Heading", type: "input" },
    ],
  },
  {
    title: "Team Section",
    fields: [
      { key: "teamLabel", label: "Small Label", type: "input" },
      { key: "teamHeading", label: "Section Heading", type: "input" },
    ],
  },
  {
    title: "Testimonials Section",
    fields: [
      { key: "testimonialsLabel", label: "Small Label", type: "input" },
      { key: "testimonialsHeading", label: "Section Heading", type: "input" },
    ],
  },
  {
    title: "Blog Section",
    fields: [
      { key: "blogLabel", label: "Small Label", type: "input" },
      { key: "blogHeading", label: "Section Heading", type: "input" },
    ],
  },
  {
    title: "Careers Section",
    fields: [
      { key: "careersLabel", label: "Small Label", type: "input" },
      { key: "careersHeading", label: "Section Heading", type: "input" },
      { key: "careersNoRolesMessage", label: "Message When No Roles Are Open", type: "textarea" },
    ],
  },
  {
    title: "Trust Bar (Stats)",
    fields: [
      { key: "statOneValue", label: "Stat 1 Value (e.g. 1+)", type: "input" },
      { key: "statOneLabel", label: "Stat 1 Label (e.g. Years Active)", type: "input" },
      { key: "statTwoValue", label: "Stat 2 Value", type: "input" },
      { key: "statTwoLabel", label: "Stat 2 Label", type: "input" },
      { key: "statThreeValue", label: "Stat 3 Value", type: "input" },
      { key: "statThreeLabel", label: "Stat 3 Label", type: "input" },
    ],
  },
  {
    title: "Final Call-to-Action Section",
    fields: [
      { key: "finalCtaHeading", label: "Heading", type: "input" },
      { key: "finalCtaDescription", label: "Description", type: "textarea" },
      { key: "finalCtaButtonLabel", label: "Button Text", type: "input" },
    ],
  },
];

const ALL_KEYS = FIELD_GROUPS.flatMap((g) => g.fields.map((f) => f.key));

export default function HomeSettingsClient() {
  const [form, setForm] = useState<Record<string, string>>(
    Object.fromEntries(ALL_KEYS.map((k) => [k, ""]))
  );
  const [isDefault, setIsDefault] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedMessage, setSavedMessage] = useState("");
  const [uploadingHero, setUploadingHero] = useState(false);
  const [openSection, setOpenSection] = useState<string | null>("Hero Section");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/home-settings", { cache: "no-store" });
        const data = await res.json();
        if (!res.ok || data.status !== "ok") throw new Error(data.message || "Could not load homepage settings.");
        if (!cancelled) {
          setForm((prev) => ({ ...prev, ...data.settings }));
          setIsDefault(data.isDefault);
        }
      } catch (loadError) {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : "Could not load homepage settings. Please retry.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, []);

  function updateField(field: string, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSave() {
    setIsSaving(true);
    setError("");
    setSavedMessage("");

    try {
      const res = await fetch("/api/home-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ ...form, heroBackgroundOpacity: Number(form.heroBackgroundOpacity || 0.28) }),
      });
      const data = await res.json();
      if (!res.ok || data.status !== "ok") throw new Error(data.message || "Failed to save homepage settings.");
      setForm((prev) => ({ ...prev, ...data.settings }));
      setIsDefault(false);
      setSavedMessage("Homepage settings saved successfully.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save homepage settings. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return <p className="text-neutral-400">Loading homepage settings...</p>;
  }

  return (
    <div className="max-w-2xl space-y-4">
      {openSection === "Hero Section" && <div className="rounded-xl border border-cyan-400/20 bg-cyan-400/5 p-4 text-sm leading-6 text-neutral-300">Upload separate desktop, tablet and mobile compositions. The visitor’s screen automatically selects the matching image; missing sizes fall back to the nearest available image. Images are cropped inside the hero frame only. Adjust each crop position with values such as 50% 50% or 65% 45%.</div>}
      {isDefault && (
        <div className="rounded-md border border-brand-cyan-400/40 bg-brand-cyan-400/10 p-3 text-sm text-brand-cyan-300">
          The homepage is showing starter content that hasn't been saved yet. Edit below and
          save to make it official.
        </div>
      )}

      {FIELD_GROUPS.map((group) => {
        const isOpen = openSection === group.title;
        return (
          <div key={group.title} className="overflow-hidden rounded-lg border border-base-800">
            <button
              type="button"
              onClick={() => setOpenSection(isOpen ? null : group.title)}
              className="flex w-full items-center justify-between bg-base-900 px-4 py-3 text-left text-sm font-semibold text-neutral-100"
            >
              {group.title}
              <span className="text-neutral-400">{isOpen ? "−" : "+"}</span>
            </button>
            {isOpen && (
              <div className="space-y-4 border-t border-base-800 bg-base-950 p-4">
                {group.fields.map((field) => (
                  <div key={field.key}>
                    <label className="block text-sm text-neutral-400">{field.label}</label>
                    {field.type === "textarea" ? (
                      <textarea
                        rows={3}
                        value={form[field.key] ?? ""}
                        onChange={(e) => updateField(field.key, e.target.value)}
                        className="mt-1 w-full min-w-0 rounded-md border border-base-800 bg-base-900 px-3 py-2 text-neutral-100 outline-none focus:border-brand-cyan-400"
                      />
                    ) : field.type === "range" ? (
                      <div className="mt-2 flex min-w-0 flex-wrap items-center gap-3">
                        <input
                          type="range"
                          min="0.05"
                          max="0.55"
                          step="0.01"
                          value={Number(form[field.key] || "0.28")}
                          onChange={(e) => updateField(field.key, e.target.value)}
                          className="min-w-0 flex-1 accent-cyan-400"
                        />
                        <output className="w-14 shrink-0 text-right text-sm font-semibold text-cyan-300">
                          {Math.round(Number(form[field.key] || "0.28") * 100)}%
                        </output>
                      </div>
                    ) : (
                      <input
                        value={form[field.key] ?? ""}
                        onChange={(e) => updateField(field.key, e.target.value)}
                        className="mt-1 w-full min-w-0 rounded-md border border-base-800 bg-base-900 px-3 py-2 text-neutral-100 outline-none focus:border-brand-cyan-400"
                      />
                    )}
                    {(field.key === "heroBackgroundImage" || field.key === "heroTabletBackgroundImage" || field.key === "heroMobileBackgroundImage") && (
                      <div className="mt-3 space-y-2">
                        <p className="text-xs leading-5 text-neutral-500">
                          {field.key === "heroBackgroundImage" ? "Desktop: landscape 16:9, recommended 1920 × 1080 or larger." : field.key === "heroTabletBackgroundImage" ? "Tablet: 4:3, recommended 1200 × 900. If omitted, desktop artwork is used." : "Mobile: portrait 4:5, recommended 1080 × 1350. If omitted, tablet then desktop artwork is used."}
                        </p>
                        <label className="inline-flex max-w-full cursor-pointer items-center rounded-lg border border-base-700 bg-base-800 px-4 py-2 text-sm text-neutral-100 hover:bg-base-700">
                          <span className="truncate">{uploadingHero ? "Uploading…" : field.key === "heroBackgroundImage" ? "Upload desktop artwork" : field.key === "heroTabletBackgroundImage" ? "Upload tablet artwork" : "Upload mobile artwork"}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/avif"
                            disabled={uploadingHero}
                            onChange={async (event) => {
                              const input = event.currentTarget;
                              const file = input.files?.[0];
                              if (!file) return;
                              setError("");
                              setSavedMessage("");
                              setUploadingHero(true);
                              try {
                                if (!file.type.startsWith("image/")) throw new Error("Choose a valid image file.");
                                if (file.size > 10 * 1024 * 1024) throw new Error("Hero images must be 10 MB or smaller.");
                                const uploaded = await uploadMediaDirect(file, "homepage-media");
                                const nextForm = {
                                  ...form,
                                  [field.key]: uploaded.url,
                                  heroBackgroundOpacity: Number(form.heroBackgroundOpacity || "0.28"),
                                };
                                const saveResponse = await fetch("/api/home-settings", {
                                  method: "PUT",
                                  headers: { "Content-Type": "application/json" },
                                  credentials: "same-origin",
                                  cache: "no-store",
                                  body: JSON.stringify(nextForm),
                                });
                                const saveData = await saveResponse.json();
                                if (!saveResponse.ok || saveData.status !== "ok") {
                                  throw new Error(saveData.message || "Image uploaded, but homepage settings could not be saved.");
                                }
                                setForm((prev) => ({ ...prev, ...saveData.settings }));
                                setIsDefault(false);
                                setSavedMessage(`${field.key === "heroBackgroundImage" ? "Desktop" : field.key === "heroTabletBackgroundImage" ? "Tablet" : "Mobile"} hero artwork uploaded and saved.`);
                              } catch (uploadError) {
                                setError(uploadError instanceof Error ? uploadError.message : "Hero artwork upload failed.");
                              } finally {
                                setUploadingHero(false);
                                input.value = "";
                              }
                            }}
                            className="sr-only"
                          />
                        </label>
                        {form[field.key] && (
                          <div className="relative h-36 w-full max-w-xl overflow-hidden rounded-xl border border-base-700 bg-base-900">
                            <img src={form[field.key]} alt={field.key === "heroBackgroundImage" ? "Desktop hero artwork preview" : field.key === "heroTabletBackgroundImage" ? "Tablet hero artwork preview" : "Mobile hero artwork preview"} className="absolute inset-0 h-full w-full object-cover" />
                            <div className="absolute inset-0 bg-gradient-to-r from-[#050818]/65 via-[#050818]/40 to-[#050818]/55" />
                            <div className="relative z-10 flex h-full flex-col justify-center px-5">
                              <span className="text-[10px] uppercase tracking-widest text-cyan-200">TGO DevStudio</span>
                              <strong className="mt-2 max-w-xs break-words text-xl font-bold text-white">{form.heroHeadline || "Your homepage headline"}</strong>
                              <p className="mt-1 max-w-xs break-words text-xs text-white/90">{form.heroSubheadline || "Your supporting text"}</p>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}

      {error && <p className="text-sm text-red-400">{error}</p>}
      {savedMessage && <p className="text-sm text-brand-cyan-300">{savedMessage}</p>}

      <button
        onClick={handleSave}
        disabled={isSaving}
        className="rounded-md brand-gradient-bg px-5 py-2 font-semibold text-base-950 disabled:opacity-60"
      >
        {isSaving ? "Saving..." : "Save Homepage Settings"}
      </button>
    </div>
  );
}
