"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Plus, Save, Search, Layers3, PackageCheck } from "lucide-react";

type Service = Record<string, any>;
const input = "w-full rounded-xl border border-white/10 bg-[#0b1228] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300/50";
const slugify = (value: string) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const blankService = (): Service => ({
  name: "", slug: "", category: "", categorySlug: "", subcategory: "", subcategorySlug: "", summary: "", description: "",
  problemSolved: "", useCases: [], targetCustomers: [], scope: [], technologies: [],
  process: [], deliverables: [], exclusions: [], estimatedTimeline: "",
  currency: "USD", pricingModel: "fixed", packages: [], status: "draft",
  marketBenchmark: { low: 0, high: 0, typical: 0, currency: "USD", methodology: "", sources: [] },
});

export default function CommercialCatalogueEditor() {
  const [items, setItems] = useState<Service[]>([]);
  const [selected, setSelected] = useState<Service | null>(null);
  const [packageJson, setPackageJson] = useState("[]");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const response = await fetch("/api/platform/commercial?resource=services&limit=200", { cache: "no-store" });
    const data = await response.json();
    if (response.ok) setItems(data.items || []);
    else setNotice(data.error || "Could not load the service catalogue.");
  }, []);
  useEffect(() => { void load(); }, [load]);

  const categories = useMemo(() => [...new Set(items.map((item) => String(item.category || "Uncategorised")))].sort(), [items]);
  const visibleItems = useMemo(() => items.filter((item) => (String(item.name) + " " + String(item.category)).toLowerCase().includes(search.toLowerCase())), [items, search]);

  function update(key: string, value: any) {
    setSelected((current) => current ? { ...current, [key]: value } : current);
  }
  function updateList(key: string, value: string) {
    update(key, value.split("\n").map((entry) => entry.trim()).filter(Boolean));
  }
  function edit(item: Service) {
    setSelected({ ...item });
    setPackageJson(JSON.stringify(item.packages || [], null, 2));
    setNotice("");
  }
  function create() {
    setSelected(blankService());
    setPackageJson(JSON.stringify([{ key: "standard", name: "Standard", summary: "", price: 0, currency: "USD", billingModel: "fixed", deliveryDays: 0, revisions: 2, features: [], deliverables: [], exclusions: [], priceBreakdown: [], addOns: [], enabled: true }], null, 2));
    setNotice("");
  }
  async function save() {
    if (!selected) return;
    setBusy(true); setNotice("");
    try {
      const packages = JSON.parse(packageJson);
      if (!Array.isArray(packages)) throw new Error("Packages must be a JSON array.");
      if (!selected.category?.trim() || !selected.subcategory?.trim() || !selected.name?.trim() || !selected.summary?.trim() || !selected.description?.trim()) {
        throw new Error("Enter the category, subcategory, service name, summary and full description.");
      }
      if (packages.some((pkg: any) => String(pkg.currency || "USD").toUpperCase() !== "USD")) {
        throw new Error("All public service prices must use USD.");
      }
      const payload = {
        ...selected,
        slug: selected.slug || slugify(selected.name),
        categorySlug: slugify(selected.category),
        subcategorySlug: slugify(selected.subcategory || "General services"),
        currency: "USD",
        packages: packages.map((pkg: any) => ({ ...pkg, currency: "USD", addOns: (pkg.addOns || []).map((addon: any) => ({ ...addon, currency: "USD" })) })),
        marketBenchmark: { ...(selected.marketBenchmark || {}), currency: "USD" },
      };
      const response = await fetch("/api/platform/commercial", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: selected._id ? "service.update" : "service.create", ...payload, id: selected._id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save the service.");
      setNotice("Service saved successfully.");
      setSelected(null);
      await load();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save the service.");
    } finally { setBusy(false); }
  }

  return <section className="space-y-6 text-white">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-xs font-bold uppercase tracking-[.2em] text-cyan-300">Content Studio / Commercial content</p><h1 className="mt-2 text-2xl font-bold sm:text-3xl">Service Catalogue</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">Organise services by category, then define each bookable/requestable service type with its own scope, price and delivery details. All public prices are in US dollars.</p></div>
      {!selected && <button onClick={create} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2.5 text-sm font-semibold text-white"><Plus size={16}/> Add service type</button>}
      {selected && <button onClick={() => setSelected(null)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-sm"><ArrowLeft size={16}/> Back to catalogue</button>}
    </header>
    {notice && <p role="status" className="rounded-xl border border-cyan-300/20 bg-cyan-300/10 p-3 text-sm text-cyan-100">{notice}</p>}

    {selected ? <div className="space-y-5 rounded-2xl border border-white/10 bg-white/[.035] p-4 sm:p-6">
      <div><h2 className="text-xl font-semibold">{selected._id ? "Edit service type" : "Create service type"}</h2><p className="mt-1 text-xs text-slate-400">The category is the parent service family, the subcategory groups related work, and each record is a requestable service type.</p></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-xs text-slate-400">Category<input className={input} placeholder="e.g. Website Development" value={selected.category || ""} onChange={(e) => update("category", e.target.value)}/></label>
        <label className="space-y-1 text-xs text-slate-400">Subcategory<input className={input} placeholder="e.g. Business & Corporate Websites" value={selected.subcategory || ""} onChange={(e) => update("subcategory", e.target.value)}/></label>
        <label className="space-y-1 text-xs text-slate-400">Service type / subcategory<input className={input} placeholder="e.g. Landing Page Website" value={selected.name || ""} onChange={(e) => { update("name", e.target.value); if (!selected._id) update("slug", slugify(e.target.value)); }}/></label>
        <label className="space-y-1 text-xs text-slate-400">URL slug<input className={input} value={selected.slug || ""} onChange={(e) => update("slug", slugify(e.target.value))}/></label>
        <label className="space-y-1 text-xs text-slate-400">Estimated delivery timeline<input className={input} placeholder="e.g. 7–12 business days" value={selected.estimatedTimeline || ""} onChange={(e) => update("estimatedTimeline", e.target.value)}/></label>
      </div>
      <label className="block space-y-1 text-xs text-slate-400">Short summary<textarea rows={2} className={input} value={selected.summary || ""} onChange={(e) => update("summary", e.target.value)}/></label>
      <label className="block space-y-1 text-xs text-slate-400">Full description — what this service is<textarea rows={5} className={input} value={selected.description || ""} onChange={(e) => update("description", e.target.value)}/></label>
      <label className="block space-y-1 text-xs text-slate-400">Problem it solves<textarea rows={3} className={input} value={selected.problemSolved || ""} onChange={(e) => update("problemSolved", e.target.value)}/></label>
      {([["targetCustomers","Who needs this service?"],["useCases","Typical use cases"],["scope","What is included?"],["deliverables","Deliverables"],["exclusions","What is not included?"],["process","Delivery process"],["technologies","Technologies"]] as const).map(([key,label]) => <label key={key} className="block space-y-1 text-xs text-slate-400">{label}<textarea rows={3} className={input} placeholder="One item per line" value={(selected[key] || []).join("\n")} onChange={(e) => updateList(key, e.target.value)}/></label>)}
      <label className="block space-y-1 text-xs text-slate-400">Packages and exact USD prices (JSON)<textarea rows={14} spellCheck={false} className={input + " font-mono text-xs"} value={packageJson} onChange={(e) => setPackageJson(e.target.value)}/><span className="block text-[11px] leading-5 text-slate-500">Each package carries its exact USD price, an itemised priceBreakdown (label and amount), inclusions, exclusions, deliverables, revisions, timeline and optional add-ons. Keep every breakdown line in USD and make the line-item total equal the package price.</span></label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-xs text-slate-400">Publication status<select className={input} value={selected.status || "draft"} onChange={(e) => update("status", e.target.value)}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></label>
        <label className="space-y-1 text-xs text-slate-400">Pricing presentation<select className={input} value={selected.pricingModel || "fixed"} onChange={(e) => update("pricingModel", e.target.value)}><option value="fixed">Fixed package price</option><option value="from">Starting from</option><option value="custom">Custom quotation</option></select></label>
      </div>
      <div className="flex flex-wrap gap-3"><button disabled={busy} onClick={() => void save()} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-cyan-400 px-5 py-2.5 text-sm font-bold text-slate-950 disabled:opacity-50"><Save size={16}/>{busy ? "Saving…" : "Save service type"}</button><button onClick={() => setSelected(null)} className="min-h-11 rounded-xl border border-white/15 px-5 py-2.5 text-sm">Cancel</button></div>
    </div> : <>
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-white/[.03] p-3"><div className="relative min-w-[220px] flex-1"><Search size={15} className="absolute left-3 top-3 text-slate-500"/><input aria-label="Search services" className={input + " pl-9"} placeholder="Search categories and service types" value={search} onChange={(e) => setSearch(e.target.value)}/></div><span className="text-xs text-slate-400">{items.length} service types · {categories.length} categories</span></div>
      {visibleItems.length === 0 ? <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center"><Layers3 className="mx-auto text-cyan-300"/><h2 className="mt-3 font-semibold">No service types found</h2><p className="mt-1 text-sm text-slate-400">Create a category and its first service type to begin.</p><button onClick={create} className="mt-4 rounded-xl bg-cyan-400 px-4 py-2 text-sm font-bold text-slate-950">Add service type</button></div> : <div className="space-y-6">{categories.filter((category) => visibleItems.some((item) => (item.category || "Uncategorised") === category)).map((category) => <section key={category}><div className="mb-3 flex items-center gap-2"><Layers3 size={17} className="text-cyan-300"/><h2 className="font-semibold">{category}</h2><span className="text-xs text-slate-500">{items.filter((item) => (item.category || "Uncategorised") === category).length} service types</span></div><div className="grid gap-3 md:grid-cols-2">{visibleItems.filter((item) => (item.category || "Uncategorised") === category).map((item) => <button key={item._id} onClick={() => edit(item)} className="rounded-xl border border-white/10 bg-white/[.03] p-4 text-left transition hover:border-cyan-300/40"><div className="flex items-start justify-between gap-3"><div><p className="text-xs text-cyan-300">{category}</p><strong className="mt-1 block">{item.name}</strong><p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-400">{item.summary}</p></div><PackageCheck size={18} className="shrink-0 text-slate-500"/></div><div className="mt-4 flex items-center justify-between text-[11px] text-slate-500"><span>{item.status} · {item.packages?.length || 0} packages</span><span>USD · v{item.version || 1}</span></div></button>)}</div></section>)}</div>}
    </>}
  </section>;
}
