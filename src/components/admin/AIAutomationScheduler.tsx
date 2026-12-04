"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Clock3, Pause, Play, RefreshCw, Save, ShieldCheck, Pencil } from "lucide-react";

type Agent = { id:string; name:string; role:string; department:string; enabled:boolean; operationalStatus:string; providerId:string; modelName:string; readinessIssues:string[] };
type Schedule = { id:string; agentId:string; title:string; prompt:string; intervalMinutes:number; recurrenceUnit:"seconds"|"minutes"|"hours"|"days"|"weeks"|"months"|"years"; recurrenceInterval:number; scheduleTime?:string; timezone?:string; enabled:boolean; reportingEnabled:boolean; nextRunAt:string; lastRunAt:string|null; lastTaskId:string|null; lastError:string };
type Data = { agents:Agent[]; schedules:Schedule[]; controls:{automationEnabled:boolean;reportingEnabled:boolean;schedulerEnabled:boolean} };

const input = "w-full rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-cyan-400/50";
const intervalLabel = (schedule:Schedule) => { const unit=schedule.recurrenceUnit||"minutes"; const n=schedule.recurrenceInterval||1; const labels={seconds:"second",minutes:"minute",hours:"hour",days:"day",weeks:"week",months:"month",years:"year"}; return `Every ${n} ${labels[unit]}${n===1?"":"s"}${schedule.scheduleTime&&["days","weeks","months","years"].includes(unit)?` at ${schedule.scheduleTime}`:""} (${schedule.timezone||"Africa/Lagos"})`; };
const dateLabel = (value?:string|null) => value ? new Date(value).toLocaleString() : "Not run yet";

export default function AIAutomationScheduler() {
  const [data,setData] = useState<Data>({agents:[],schedules:[],controls:{automationEnabled:true,reportingEnabled:true,schedulerEnabled:true}});
  const [loading,setLoading] = useState(true);
  const [refreshing,setRefreshing] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [verification,setVerification] = useState<Record<string,string>>({});
  const [verifyingAll,setVerifyingAll] = useState(false);
  const [form,setForm] = useState<{agentId:string;title:string;prompt:string;recurrenceUnit:"seconds"|"minutes"|"hours"|"days"|"weeks"|"months"|"years";recurrenceInterval:number;scheduleTime:string;timezone:string}>({agentId:"",title:"Daily operational review",prompt:"Review the information explicitly provided in this task. Produce a concise report with findings, risks, recommended next steps and decisions that require founder approval. Do not claim to have accessed external systems or live data.",recurrenceUnit:"days",recurrenceInterval:1,scheduleTime:"08:00",timezone:"Africa/Lagos"});

  const load = useCallback(async(silent=false) => {
    setRefreshing(true);
    try {
      const response = await fetch("/api/platform/ai-automation",{cache:"no-store"});
      const json = await response.json();
      if(!response.ok) throw new Error(json.error || "Could not load AI automation schedules.");
      setData({agents:json.agents||[],schedules:json.schedules||[],controls:json.controls||{automationEnabled:true,reportingEnabled:true,schedulerEnabled:true}});
      setError("");
    } catch(e) { setError(e instanceof Error?e.message:"Could not load AI automation schedules."); }
    finally { if(!silent) setLoading(false); setRefreshing(false); }
  },[]);

  useEffect(()=>{
    void load();
    const timer=window.setInterval(()=>{if(document.visibilityState==="visible")void load(true);},15000);
    const onVisible=()=>{if(document.visibilityState==="visible")void load(true);};
    document.addEventListener("visibilitychange",onVisible);
    return ()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",onVisible);};
  },[load]);

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();setBusy(true);setNotice("");setError("");
    try {
      const response=await fetch("/api/platform/ai-automation",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(form)});
      const json=await response.json();
      if(!response.ok) throw new Error(json.error||"Could not save automation schedule.");
      setNotice("Recurring schedule saved. The selected local time and repeat interval will be applied; the Cloudflare scheduler checks for due work every minute.");
      await load(true);
    } catch(e) {setError(e instanceof Error?e.message:"Could not save automation schedule.");}
    finally {setBusy(false);}
  }

  async function toggle(schedule:Schedule) {
    setBusy(true);setNotice("");setError("");
    try {
      const response=await fetch("/api/platform/ai-automation",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:schedule.enabled?"disable":"enable",scheduleId:schedule.id})});
      const json=await response.json();if(!response.ok)throw new Error(json.error||"Could not update schedule.");
      setNotice(schedule.enabled?"Automation paused.":"Automation resumed.");await load(true);
    } catch(e){setError(e instanceof Error?e.message:"Could not update schedule.");}
    finally{setBusy(false);}
  }

  async function setSchedulerEnabled(enabled:boolean) {
    setBusy(true);setNotice("");setError("");
    try {
      const response=await fetch("/api/platform/ai-automation",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"scheduler-enabled",enabled})});
      const json=await response.json();if(!response.ok)throw new Error(json.error||"Could not update Cloudflare scheduler control.");
      setNotice(enabled?"Cloudflare automation scheduler enabled.":"Cloudflare automation scheduler paused. No scheduled automation endpoints will be called until it is enabled again.");
      await load(true);
    } catch(e){setError(e instanceof Error?e.message:"Could not update Cloudflare scheduler control.");}
    finally{setBusy(false);}
  }

  async function configureAllReadyEmployees() {
    setBusy(true);setNotice("");setError("");
    try {
      const response=await fetch("/api/platform/ai-automation",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"configure-all-ready-employees"})});
      const json=await response.json();if(!response.ok)throw new Error(json.error||"Could not configure employee schedules.");
      setNotice("Schedule coverage updated: "+json.created+" new employee schedule(s), "+json.existing+" already configured, "+json.skippedNotReady+" employee(s) skipped because they are disabled or not readiness-verified; "+(json.skippedEventDriven||0)+" customer-support/customer-success employee(s) remain event-triggered by incoming messages. Default: daily at 08:00 Africa/Lagos. You can edit each schedule individually.");
      await load(true);
    } catch(e){setError(e instanceof Error?e.message:"Could not configure employee schedules.");}
    finally{setBusy(false);}
  }

  async function setBulk(action:"bulk-automation"|"bulk-reporting",enabled:boolean) {
    setBusy(true);setNotice("");setError("");
    try {
      const response=await fetch("/api/platform/ai-automation",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,enabled})});
      const json=await response.json();if(!response.ok)throw new Error(json.error||"Could not update bulk setting.");
      setNotice(action==="bulk-automation"?(enabled?"All eligible employee schedules have been enabled.":"All recurring employee automation has been paused. Manual assignments remain available."):(enabled?"Scheduled reports and report notifications have been enabled globally.":"Scheduled work will continue, but report notifications are globally disabled."));
      await load(true);
    } catch(e){setError(e instanceof Error?e.message:"Could not update bulk setting.");}
    finally{setBusy(false);}
  }

  async function setReporting(schedule:Schedule) {
    setBusy(true);setNotice("");setError("");
    try {
      const response=await fetch("/api/platform/ai-automation",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"set-reporting",scheduleId:schedule.id,enabled:!schedule.reportingEnabled})});
      const json=await response.json();if(!response.ok)throw new Error(json.error||"Could not update report preference.");
      setNotice(schedule.reportingEnabled?"Reporting disabled for this employee; scheduled work continues.":"Reporting enabled for this employee.");
      await load(true);
    } catch(e){setError(e instanceof Error?e.message:"Could not update report preference.");}
    finally{setBusy(false);}
  }

  async function verifyAgent(agentId:string) {
    setVerification(current=>({...current,[agentId]:"Testing assigned provider/model…"}));
    try {
      const response=await fetch("/api/platform/ai-automation",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"verify-agent",agentId})});
      const json=await response.json();
      const result=json.success ? (json.status==="ready"?"Live provider test passed · employee ready":"Live provider test passed · configuration still needs attention") : (json.error||json.issues?.join(" ")||"Provider test failed.");
      setVerification(current=>({...current,[agentId]:result}));
      await load(true);
    } catch(e) {setVerification(current=>({...current,[agentId]:e instanceof Error?e.message:"Provider test failed."}));}
  }

  async function verifyAllAssigned() {
    const assigned=data.agents.filter(agent=>agent.providerId&&agent.modelName);
    if(!assigned.length){setError("No employees have an assigned provider/model to test.");return;}
    setVerifyingAll(true);setNotice("");
    let passed=0,failed=0;
    for(let index=0;index<assigned.length;index++){
      const agent=assigned[index];
      setVerification(current=>({...current,[agent.id]:"Testing "+(index+1)+" of "+assigned.length+"…"}));
      try {
        const response=await fetch("/api/platform/ai-automation",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"verify-agent",agentId:agent.id})});
        const json=await response.json();
        if(json.success)passed++;else failed++;
        setVerification(current=>({...current,[agent.id]:json.success?(json.status==="ready"?"Live test passed · ready":"Provider passed · role configuration needs attention"):(json.error||json.issues?.join(" ")||"Provider test failed.")}));
      } catch(e) {failed++;setVerification(current=>({...current,[agent.id]:e instanceof Error?e.message:"Provider test failed."}));}
      await load(true);
      if(index<assigned.length-1)await new Promise(resolve=>window.setTimeout(resolve,4000));
    }
    setNotice("Employee verification finished: "+passed+" provider test(s) passed, "+failed+" failed. Employees without an assigned provider/model were not testable yet.");
    setVerifyingAll(false);
  }

  const eligible=data.agents.filter(a=>a.enabled&&a.operationalStatus==="ready"&&a.providerId&&a.modelName);
  return <section className="space-y-4 rounded-2xl border border-cyan-400/20 bg-slate-950/50 p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em] text-cyan-300"><Clock3 size={15}/> Recurring AI employee automation</p><h2 className="mt-1 text-lg font-semibold text-white">Scheduled work and automatic reports</h2><p className="mt-1 max-w-3xl text-xs leading-5 text-slate-400">Set a recurring text-only assignment for an enabled, readiness-verified employee with an exact tested provider/model. The Cloudflare scheduler polls once per minute; second-based intervals are stored but cannot execute more frequently than that polling cadence. Scheduled runs cannot publish, send messages, spend money, change records or deploy; those actions remain approval-gated.</p></div>
      <button type="button" onClick={()=>void load()} className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300"><RefreshCw size={14} className={refreshing?"animate-spin":""}/> Refresh</button>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-400/20 bg-violet-400/5 p-4">
      <div><p className="text-sm font-semibold text-white">Configure every ready AI employee</p><p className="mt-1 text-xs text-slate-400">Creates a role-specific, read-only daily report schedule for each enabled and readiness-verified employee that does not already have one. Existing schedules are preserved.</p></div>
      <button type="button" disabled={busy||loading||!data.agents.some(a=>a.enabled&&a.operationalStatus==="ready"&&!data.schedules.some(s=>s.agentId===a.id))} onClick={()=>void configureAllReadyEmployees()} className="min-h-10 rounded-lg bg-violet-500/20 px-3 py-2 text-xs font-semibold text-violet-100 disabled:opacity-40">Configure missing employee schedules</button>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4">
      <div><p className="text-sm font-semibold text-white">Cloudflare automation scheduler</p><p className="mt-1 text-xs text-slate-400">Founder-only master switch for the external Cloudflare Worker. Pausing this prevents the Worker from calling the platform's scheduled automation endpoints. This is separate from the Cloudflare Turnstile website-verification setting.</p><p className="mt-2 text-[11px] text-slate-400">Scheduler status: <span className={data.controls.schedulerEnabled?"text-emerald-300":"text-rose-300"}>{data.controls.schedulerEnabled?"Enabled":"Paused"}</span></p></div>
      <div className="flex gap-2"><button type="button" disabled={busy||data.controls.schedulerEnabled} onClick={()=>void setSchedulerEnabled(true)} className="rounded-lg bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 disabled:opacity-40">Enable scheduler</button><button type="button" disabled={busy||!data.controls.schedulerEnabled} onClick={()=>void setSchedulerEnabled(false)} className="rounded-lg bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200 disabled:opacity-40">Pause scheduler</button></div>
    </div>
    <div className="grid gap-3 rounded-xl border border-cyan-400/20 bg-black/20 p-4 md:grid-cols-2">
      <div><p className="text-sm font-semibold text-white">All employee automation</p><p className="mt-1 text-xs text-slate-400">Pause or resume recurring automation for every AI employee at once. Manual tasks and direct assignments remain available while paused.</p><div className="mt-3 flex gap-2"><button type="button" disabled={busy||data.controls.automationEnabled} onClick={()=>void setBulk("bulk-automation",true)} className="rounded-lg bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 disabled:opacity-40">Enable all automation</button><button type="button" disabled={busy||!data.controls.automationEnabled} onClick={()=>void setBulk("bulk-automation",false)} className="rounded-lg bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200 disabled:opacity-40">Pause all automation</button></div><p className="mt-2 text-[11px] text-slate-500">Global status: {data.controls.automationEnabled?"Enabled":"Paused"}</p></div>
      <div><p className="text-sm font-semibold text-white">All employee reports</p><p className="mt-1 text-xs text-slate-400">This controls report notifications independently. Employees continue their scheduled work when reporting is off.</p><div className="mt-3 flex gap-2"><button type="button" disabled={busy||data.controls.reportingEnabled} onClick={()=>void setBulk("bulk-reporting",true)} className="rounded-lg bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 disabled:opacity-40">Enable all reports</button><button type="button" disabled={busy||!data.controls.reportingEnabled} onClick={()=>void setBulk("bulk-reporting",false)} className="rounded-lg bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200 disabled:opacity-40">Disable all reports</button></div><p className="mt-2 text-[11px] text-slate-500">Global status: {data.controls.reportingEnabled?"Enabled":"Disabled"}</p></div>
    </div>
    {error&&<div role="alert" className="rounded-xl border border-rose-400/30 bg-rose-400/10 p-3 text-sm text-rose-200">{error}</div>}
    {notice&&<div role="status" className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 p-3 text-sm text-emerald-200">{notice}</div>}
    <div className="grid gap-4 lg:grid-cols-[1fr_1.15fr]">
      <form onSubmit={submit} className="space-y-3 rounded-xl border border-white/10 bg-black/20 p-4">
        <h3 className="font-semibold text-white">Create or update a schedule</h3>
        <label className="block text-xs text-slate-400">AI employee<select className={input+" mt-1"} required value={form.agentId} onChange={e=>setForm({...form,agentId:e.target.value})}><option value="">Select a ready employee</option>{eligible.map(a=><option key={a.id} value={a.id}>{a.name} · {a.department}</option>)}</select></label>
        <label className="block text-xs text-slate-400">Task title<input className={input+" mt-1"} required maxLength={180} value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>
        <label className="block text-xs text-slate-400">Instructions<textarea className={input+" mt-1 min-h-32"} required minLength={20} maxLength={12000} value={form.prompt} onChange={e=>setForm({...form,prompt:e.target.value})}/></label>
        <div className="grid grid-cols-2 gap-3"><label className="block text-xs text-slate-400">Repeat every<input aria-label="Repeat interval amount" type="number" min={1} max={form.recurrenceUnit==="seconds"?86400:form.recurrenceUnit==="minutes"?525600:form.recurrenceUnit==="hours"?8760:form.recurrenceUnit==="weeks"?520:form.recurrenceUnit==="months"?120:form.recurrenceUnit==="years"?100:3650} className={input+" mt-1"} required value={form.recurrenceInterval} onChange={e=>setForm({...form,recurrenceInterval:Number(e.target.value)})}/></label><label className="block text-xs text-slate-400">Interval unit<select className={input+" mt-1"} value={form.recurrenceUnit} onChange={e=>setForm({...form,recurrenceUnit:e.target.value as typeof form.recurrenceUnit})}><option value="seconds">Seconds</option><option value="minutes">Minutes</option><option value="hours">Hours</option><option value="days">Days</option><option value="weeks">Weeks</option><option value="months">Months</option><option value="years">Years</option></select></label></div>
        <div className="grid grid-cols-2 gap-3"><label className="block text-xs text-slate-400">Run time (local)<input type="time" className={input+" mt-1"} value={form.scheduleTime} disabled={["seconds","minutes","hours"].includes(form.recurrenceUnit)} onChange={e=>setForm({...form,scheduleTime:e.target.value})}/></label><label className="block text-xs text-slate-400">Time zone<input className={input+" mt-1"} value={form.timezone} placeholder="Africa/Lagos" onChange={e=>setForm({...form,timezone:e.target.value})}/></label></div>
        <p className="text-[11px] text-slate-500">For days, weeks, months and years, choose the local time the employee should run. Monthly schedules repeat on the same calendar day (clamped to the last day of shorter months). Seconds, minutes and hours run as elapsed intervals. The scheduler checks due work on its configured polling cycle, so sub-minute intervals are stored but cannot be guaranteed to execute every second.</p>
        <button disabled={busy||eligible.length===0} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-50"><Save size={16}/> Save recurring assignment</button>
        {eligible.length===0&&<p className="text-xs text-amber-200">No AI employees currently meet the operational requirements. Verify the employee's provider/model and readiness first.</p>}
      </form>
      <div className="space-y-3">
        <h3 className="font-semibold text-white">Current schedules <span className="text-xs font-normal text-slate-500">· auto-refreshes every 15 seconds</span></h3>
        {loading?<p className="text-sm text-slate-400">Loading schedules…</p>:data.schedules.length===0?<p className="rounded-xl border border-dashed border-white/10 p-5 text-sm text-slate-400">No recurring schedules configured yet.</p>:data.schedules.map(schedule=>{
          const agent=data.agents.find(a=>a.id===schedule.agentId);
          return <article key={schedule.id} className="rounded-xl border border-white/10 bg-black/20 p-4">
            <div className="flex items-start justify-between gap-3"><div><p className="font-semibold text-white">{schedule.title}</p><p className="mt-1 text-xs text-slate-400">{agent?.name||"AI employee"} · {intervalLabel(schedule)}</p></div><span className={"rounded-full px-2 py-1 text-[10px] uppercase "+(schedule.enabled?"bg-emerald-400/10 text-emerald-300":"bg-slate-700 text-slate-300")}>{schedule.enabled?"Active":"Paused"}</span></div>
            <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-xs text-slate-400">{schedule.prompt}</p>
            <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-slate-500"><p>Next run: <span className="block text-slate-300">{dateLabel(schedule.nextRunAt)}</span></p><p>Last run: <span className="block text-slate-300">{dateLabel(schedule.lastRunAt)}</span></p></div>
            {schedule.lastError&&<p className="mt-2 rounded-lg bg-rose-400/10 p-2 text-xs text-rose-200">Last issue: {schedule.lastError}</p>}
            <button type="button" disabled={busy} onClick={()=>{setForm({agentId:schedule.agentId,title:schedule.title,prompt:schedule.prompt,recurrenceUnit:schedule.recurrenceUnit||"days",recurrenceInterval:schedule.recurrenceInterval||1,scheduleTime:schedule.scheduleTime||"08:00",timezone:schedule.timezone||"Africa/Lagos"});setNotice("Schedule loaded into the editor. Save to apply your changes.");window.scrollTo({top:0,behavior:"smooth"});}} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-lg border border-cyan-400/20 px-3 py-2 text-xs text-cyan-200"><Pencil size={14}/> Edit schedule</button>
            <button type="button" disabled={busy} onClick={()=>void toggle(schedule)} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-200">{schedule.enabled?<><Pause size={14}/> Pause automation</>:<><Play size={14}/> Resume automation</>}</button>
            <button type="button" disabled={busy} onClick={()=>void setReporting(schedule)} className="ml-2 mt-3 inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-200">{schedule.reportingEnabled?<><Pause size={14}/> Disable reports</>:<><Play size={14}/> Enable reports</>}</button>
            <p className="mt-2 text-[11px] text-slate-500">Report notifications: {schedule.reportingEnabled?"On":"Off"} · Scheduled automation: {schedule.enabled?"On":"Off"}</p>
          </article>;
        })}
      </div>
    </div>
    <section className="space-y-3 rounded-xl border border-white/10 bg-black/20 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold text-white">Employee-by-employee live verification</h3><p className="mt-1 text-xs text-slate-400">Tests each employee's exact assigned provider/model with a small live generation, records provider diagnostics, and recalculates role readiness. Employees without a provider/model assignment are shown as not testable yet.</p></div><button type="button" disabled={verifyingAll||busy||!data.agents.some(a=>a.providerId&&a.modelName)} onClick={()=>void verifyAllAssigned()} className="min-h-10 rounded-lg border border-cyan-400/30 px-3 py-2 text-xs font-semibold text-cyan-200 disabled:opacity-50">{verifyingAll?"Verifying employees…":"Verify all assigned employees"}</button></div>
      <div className="grid gap-2 sm:grid-cols-2">
        {data.agents.map(agent=><div key={agent.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 p-3"><div className="min-w-0"><p className="truncate text-sm font-medium text-slate-200">{agent.name}</p><p className="text-[10px] text-slate-500">{agent.department} · {agent.operationalStatus} · {agent.providerId?agent.modelName||"Model missing":"Provider not assigned"}</p>{verification[agent.id]&&<p className="mt-1 text-[11px] text-cyan-200">{verification[agent.id]}</p>}</div><button type="button" disabled={busy||verifyingAll||!agent.providerId||!agent.modelName} onClick={()=>void verifyAgent(agent.id)} className="min-h-9 rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-200 disabled:opacity-40">Test provider</button></div>)}
      </div>
    </section>
    <div className="flex items-start gap-2 rounded-xl border border-emerald-400/15 bg-emerald-400/5 p-3 text-xs leading-5 text-emerald-100"><ShieldCheck size={16} className="mt-0.5 shrink-0"/> Every scheduled run is recorded in the AI task history and provider diagnostics. Provider failures, disabled employees, readiness failures and daily token-budget limits are reported rather than silently marked complete.</div>
  </section>;
}
