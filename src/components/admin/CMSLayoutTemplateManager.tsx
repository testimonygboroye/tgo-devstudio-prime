"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { LayoutTemplate, Plus, RefreshCw, History } from "lucide-react";

type Template = { _id: string; name: string; slug: string; pageType: string; description: string; status: "draft"|"active"|"archived"; updatedAt: string };
type Props = { onViewVersions: (id: string) => void };
export default function CMSLayoutTemplateManager({ onViewVersions }: Props) {
  const [items,setItems]=useState<Template[]>([]);
  const [name,setName]=useState("");
  const [slug,setSlug]=useState("");
  const [pageType,setPageType]=useState("landing");
  const [description,setDescription]=useState("");
  const [loading,setLoading]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const load=useCallback(async()=>{setLoading(true);try{const r=await fetch("/api/platform/cms-templates",{cache:"no-store"});const d=await r.json();if(!r.ok||d.status!=="ok")throw new Error(d.message||"Could not load CMS templates.");setItems(d.templates||[]);}catch(e){setError(e instanceof Error?e.message:"Could not load CMS templates.");}finally{setLoading(false);}},[]);
  useEffect(()=>{void load();},[load]);
  async function create(e:FormEvent){e.preventDefault();setBusy(true);setError("");try{const r=await fetch("/api/platform/cms-templates",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,slug,pageType,description,sections:[]})});const d=await r.json();if(!r.ok||d.status!=="ok")throw new Error(d.message||"Could not create CMS template.");setName("");setSlug("");setDescription("");await load();}catch(e){setError(e instanceof Error?e.message:"Could not create CMS template.");}finally{setBusy(false);}}
  return <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
    <div className="flex items-center justify-between gap-3"><div><h2 className="flex items-center gap-2 text-xl font-semibold"><LayoutTemplate className="h-5 w-5"/>CMS layout templates</h2><p className="mt-1 text-sm text-[var(--text-secondary)]">Create and manage reusable page-layout templates. Every edit and deletion is versioned automatically.</p></div><button onClick={()=>void load()} disabled={loading} className="rounded-lg border border-[var(--border)] p-2"><RefreshCw className="h-4 w-4"/></button></div>
    <form onSubmit={create} className="grid gap-3 md:grid-cols-2">
      <input required value={name} onChange={e=>{setName(e.target.value);setSlug(e.target.value.toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""));}} maxLength={120} placeholder="Template name" className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-3 text-sm"/>
      <input required value={slug} onChange={e=>setSlug(e.target.value)} maxLength={140} placeholder="template-slug" className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-3 text-sm"/>
      <select value={pageType} onChange={e=>setPageType(e.target.value)} className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-3 text-sm"><option value="homepage">Homepage</option><option value="about">About</option><option value="services">Services</option><option value="blog">Blog</option><option value="case-study">Case study</option><option value="landing">Landing page</option><option value="custom">Custom page</option></select>
      <input value={description} onChange={e=>setDescription(e.target.value)} maxLength={3000} placeholder="Template purpose and notes" className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-3 text-sm"/>
      <button disabled={busy} className="flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50 md:col-span-2"><Plus className="h-4 w-4"/>{busy?"Creating…":"Create CMS template"}</button>
    </form>
    {error&&<p role="alert" className="text-sm text-red-500">{error}</p>}
    <div className="space-y-2">{items.map(item=><div key={item._id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] p-3"><div><p className="font-semibold">{item.name} <span className="ml-2 text-xs font-normal text-[var(--text-secondary)]">{item.status}</span></p><p className="text-xs text-[var(--text-secondary)]">{item.pageType} · {item.slug} · Updated {new Date(item.updatedAt).toLocaleString()}</p><p className="mt-1 text-[10px] text-[var(--text-secondary)]">ID: {item._id}</p></div><button onClick={()=>onViewVersions(item._id)} className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold"><History className="mr-1 inline h-3.5 w-3.5"/>Version history</button></div>)}{!loading&&items.length===0&&<p className="text-sm text-[var(--text-secondary)]">No CMS templates yet.</p>}</div>
  </section>;
}
