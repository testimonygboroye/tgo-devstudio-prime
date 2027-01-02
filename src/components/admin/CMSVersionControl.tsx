"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { History, RotateCcw, Save, Eye, RefreshCw, AlertTriangle } from "lucide-react";
import CMSLayoutTemplateManager from "@/components/admin/CMSLayoutTemplateManager";

const RESOURCES = [
  ["homepageSettings","Homepage settings","global"],
  ["homepageSettingsTranslation","Homepage translation (per language)",""],
  ["homepageSettingsTranslation","Homepage translation (per language)",""],
  ["globalBranding","Global branding","global"],
  ["header","Header","global"],
  ["footer","Footer","global"],
  ["navigation","Navigation","global"],
  ["seoSettings","SEO settings","global"],
  ["aboutSettings","About settings","global"],
  ["aboutSettingsTranslation","About translation (per language)",""],
  ["pageTranslation","Legal and policy page translation (per language)",""],
  ["contactSettings","Contact details","global"],
  ["bookingSettings","Discovery call settings","global"],
  ["themeSettings","Theme settings","global"],
  ["blogPost","Blog post",""],
  ["blogPostTranslation","Blog post translation (per language)",""],
  ["caseStudy","Case study",""],
  ["caseStudyTranslation","Case study translation (per language)",""],
  ["service","Service",""],
  ["serviceTranslation","Service translation (per language)",""],
  ["teamMember","Team member",""],
  ["teamMemberTranslation","Team member translation (per language)",""],
  ["testimonial","Testimonial",""],
  ["testimonialTranslation","Testimonial translation (per language)",""],
  ["processStep","Process step",""],
  ["processStepTranslation","Process step translation (per language)",""],
  ["jobOpening","Job opening",""],
  ["jobOpeningTranslation","Job opening translation (per language)",""],
  ["customPageSection","Custom page section",""],
  ["mediaCollection","Media collection",""],
  ["mediaAsset","Media asset",""],
  ["cmsTemplate","CMS layout template",""],
  ["projectWorkflowTemplate","Project workflow template",""],
  ["faqItem","FAQ item",""],
  ["faqItemTranslation","FAQ translation (per language)",""],
  ["helpArticle","Help article",""],
  ["helpArticleTranslation","Help article translation (per language)",""],
  ["stackItem","Stack item",""],
  ["stackItemTranslation","Stack item translation (per language)",""],
  ["availabilitySettings","Availability settings","global"],
  ["launchSettings","Launch settings","global"],
] as const;

type Version = { _id: string; snapshot: Record<string, unknown>; changeType: string; note: string; actorName: string; createdAt: string; deleted?: boolean };
type ApiData = { status: string; current: Record<string, unknown> | null; versions: Version[]; preview?: { version: Version; target: Record<string, unknown>; current: Record<string, unknown> | null } | null; message?: string };
type CatalogItem = { id: string; label: string };

export default function CMSVersionControl() {
  const [entityType,setEntityType]=useState<string>("homepageSettings");
  const [entityKey,setEntityKey]=useState("global");
  const [data,setData]=useState<ApiData|null>(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [note,setNote]=useState("");
  const [preview,setPreview]=useState<ApiData["preview"]>(null);
  const [busy,setBusy]=useState(false);
  const [confirmation,setConfirmation]=useState("");
  const [selected,setSelected]=useState<Version|null>(null);
  const [catalog,setCatalog]=useState<CatalogItem[]>([]);
  const [catalogLoading,setCatalogLoading]=useState(false);
  const preserveKeyRef=useRef(false);
  const selectedResource=RESOURCES.find((item)=>item[0]===entityType);
  const singleton=Boolean(selectedResource?.[2]);
  const endpoint=useMemo(()=>"/api/platform/cms-versions/"+encodeURIComponent(entityType)+"/"+encodeURIComponent(singleton?"global":entityKey.trim()),[entityType,entityKey,singleton]);

  useEffect(()=>{if(preserveKeyRef.current){preserveKeyRef.current=false;return;}if(singleton)setEntityKey("global");else setEntityKey("");},[entityType,singleton]);
  useEffect(()=>{let active=true;setCatalogLoading(true);fetch("/api/platform/cms-versions/catalog?entityType="+encodeURIComponent(entityType),{cache:"no-store"}).then(r=>r.json()).then(d=>{if(active&&d.status==="ok")setCatalog(d.items||[]);}).catch(()=>{if(active)setCatalog([]);}).finally(()=>{if(active)setCatalogLoading(false);});return()=>{active=false;};},[entityType]);

  async function load() {
    if(!singleton&&!entityKey.trim()){setError("Enter the exact CMS resource ID.");return;}
    setLoading(true);setError("");setPreview(null);setSelected(null);
    try{const response=await fetch(endpoint,{cache:"no-store",credentials:"same-origin"});const result=await response.json() as ApiData;if(!response.ok||result.status!=="ok")throw new Error(result.message||"Could not load version history.");setData(result);}catch(e){setError(e instanceof Error?e.message:"Could not load version history.");}finally{setLoading(false);}
  }
  async function viewTemplateVersions(id:string) {
    preserveKeyRef.current=true;setEntityType("cmsTemplate");setEntityKey(id);setLoading(true);setError("");setPreview(null);setSelected(null);
    try{const response=await fetch("/api/platform/cms-versions/cmsTemplate/"+encodeURIComponent(id),{cache:"no-store",credentials:"same-origin"});const result=await response.json() as ApiData;if(!response.ok||result.status!=="ok")throw new Error(result.message||"Could not load template versions.");setData(result);}catch(e){setError(e instanceof Error?e.message:"Could not load template versions.");}finally{setLoading(false);}
  }
  async function snapshot(){
    setBusy(true);setError("");
    try{const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",body:JSON.stringify({action:"snapshot",description:note.trim()||"Manual snapshot"})});const result=await response.json();if(!response.ok||result.status!=="ok")throw new Error(result.message||"Snapshot failed.");setNote("");await load();}catch(e){setError(e instanceof Error?e.message:"Snapshot failed.");}finally{setBusy(false);}
  }
  async function openPreview(version:Version){
    setSelected(version);setError("");
    try{const response=await fetch(endpoint+"?preview="+encodeURIComponent(version._id),{cache:"no-store",credentials:"same-origin"});const result=await response.json() as ApiData;if(!response.ok||result.status!=="ok")throw new Error(result.message||"Preview unavailable.");setPreview(result.preview||null);}catch(e){setError(e instanceof Error?e.message:"Preview unavailable.");}
  }
  async function restore(){
    if(!selected)return;
    setBusy(true);setError("");
    try{const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",body:JSON.stringify({action:"restore",versionId:selected._id,confirmation,description:"Restored from CMS version history"})});const result=await response.json();if(!response.ok||result.status!=="ok")throw new Error(result.message||"Restore failed.");setConfirmation("");setSelected(null);setPreview(null);await load();}catch(e){setError(e instanceof Error?e.message:"Restore failed.");}finally{setBusy(false);}
  }
  const json=(value:unknown)=>JSON.stringify(value??{},null,2);
  const changedFields=preview?Array.from(new Set([...Object.keys(preview.current||{}),...Object.keys(preview.target||{})])).filter(key=>JSON.stringify((preview.current||{})[key])!==JSON.stringify((preview.target||{})[key])):[];
  return <div className="space-y-6">
    <header><div className="flex items-center gap-3"><History className="h-7 w-7 text-[var(--accent)]"/><h1 className="text-3xl font-bold">CMS Version Control</h1></div><p className="mt-2 max-w-3xl text-sm text-[var(--text-secondary)]">Review automatic snapshots, create manual snapshots, compare saved content with the current resource, and restore a selected version. Every restore creates a safety snapshot and an audit record. Retention is controlled by CMS_VERSION_RETENTION_DAYS (0 keeps versions indefinitely).</p></header>
    <CMSLayoutTemplateManager onViewVersions={viewTemplateVersions}/>
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
      <div className="grid gap-4 md:grid-cols-[1fr_1fr_auto]">
        <label className="text-sm font-medium">CMS resource<select className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3" value={entityType} onChange={e=>setEntityType(e.target.value)}>{RESOURCES.map(r=><option key={r[0]} value={r[0]}>{r[1]}</option>)}</select></label>
        <label className="text-sm font-medium">Resource ID{singleton?<span className="mt-2 block rounded-xl border border-[var(--border)] p-3 text-[var(--text-secondary)]">Global singleton</span>:<><select className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3" value={catalog.some(item=>item.id===entityKey)?entityKey:""} onChange={e=>setEntityKey(e.target.value)}><option value="">{catalogLoading?"Loading resources…":"Select a resource (or enter its ID below)"}</option>{catalog.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select><input className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3" value={entityKey} onChange={e=>setEntityKey(e.target.value)} placeholder={entityType.endsWith("Translation")?"MongoDB ID:language (e.g. 64…:fr)":"Paste the exact resource MongoDB ID"}/></>}</label>
        <button onClick={()=>void load()} disabled={loading||(!singleton&&!entityKey.trim())} className="self-end rounded-xl bg-[var(--accent)] px-5 py-3 font-semibold text-white disabled:opacity-50"><RefreshCw className="mr-2 inline h-4 w-4"/>{loading?"Loading…":"Load history"}</button>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row"><input value={note} onChange={e=>setNote(e.target.value)} maxLength={300} placeholder="Optional snapshot description" className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3"/><button onClick={()=>void snapshot()} disabled={!data||busy||loading} className="rounded-xl border border-[var(--border)] px-5 py-3 font-semibold disabled:opacity-50"><Save className="mr-2 inline h-4 w-4"/>Create manual snapshot</button></div>
    </section>
    {error&&<div role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-500">{error}</div>}
    {data&&<section className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><h2 className="mb-4 text-xl font-semibold">Version history ({data.versions.length})</h2>{data.versions.length===0?<p className="text-sm text-[var(--text-secondary)]">No snapshots have been recorded for this resource yet. Save the resource once or create a manual snapshot.</p>:<div className="space-y-3">{data.versions.map(v=><button key={v._id} onClick={()=>void openPreview(v)} className={"w-full rounded-xl border p-4 text-left transition "+(selected?._id===v._id?"border-[var(--accent)] bg-[var(--accent)]/5":"border-[var(--border)] hover:border-[var(--accent)]")}><div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">{v.changeType==="restore"?"Restoration":v.deleted?"Deleted content snapshot":"Saved version"}</span><span className="text-xs text-[var(--text-secondary)]">{new Date(v.createdAt).toLocaleString()}</span></div><p className="mt-1 text-sm text-[var(--text-secondary)]">{v.note||"Content snapshot"}</p><p className="mt-2 text-xs text-[var(--text-secondary)]">By {v.actorName||"System"} · {v._id}</p></button>)}</div>}</div>
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><h2 className="mb-4 text-xl font-semibold">Before-and-after preview</h2>{preview&&selected?<><div className="mb-3 flex flex-wrap items-center gap-2"><span className="rounded-full bg-[var(--accent)]/10 px-3 py-1 text-xs font-semibold">Selected snapshot</span><span className="rounded-full border border-[var(--border)] px-3 py-1 text-xs">{changedFields.length} changed field(s)</span>{selected.deleted&&<span className="rounded-full bg-amber-500/10 px-3 py-1 text-xs">Deleted resource</span>}</div><p className="mb-3 text-xs text-[var(--text-secondary)]">Changed fields: {changedFields.join(", ") || "No differences detected."}</p><div className="grid gap-3"><div><h3 className="mb-2 text-sm font-semibold">Current content</h3><pre className="max-h-56 overflow-auto rounded-xl bg-[var(--background)] p-3 text-xs">{json(preview.current)}</pre></div><div><h3 className="mb-2 text-sm font-semibold">Selected version</h3><pre className="max-h-56 overflow-auto rounded-xl bg-[var(--background)] p-3 text-xs">{json(preview.target)}</pre></div></div><div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4"><p className="text-sm"><AlertTriangle className="mr-2 inline h-4 w-4"/>Restoring replaces only the selected resource category. Type <strong>RESTORE</strong> to confirm.</p><input value={confirmation} onChange={e=>setConfirmation(e.target.value)} placeholder="Type RESTORE" className="mt-3 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3"/><button onClick={()=>void restore()} disabled={busy||confirmation!=="RESTORE"} className="mt-3 rounded-xl bg-[var(--accent)] px-5 py-3 font-semibold text-white disabled:opacity-50"><RotateCcw className="mr-2 inline h-4 w-4"/>{busy?"Restoring…":"Confirm restoration"}</button></div></>:<p className="text-sm text-[var(--text-secondary)]"><Eye className="mr-2 inline h-4 w-4"/>Select a saved version to inspect its snapshot before restoring it.</p>}</div>
    </section>}
  </div>;
}
