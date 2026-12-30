"use client";
import {useState} from "react";
export default function OperationRequestForm({kind,title,description,allowImmediate=true,isFounder=false}:{kind:"analytics_rollover"|"site_lock"|"site_unlock";title:string;description:string;allowImmediate?:boolean;isFounder?:boolean}){
 const [executeAt,setExecuteAt]=useState(()=>{const d=new Date(Date.now()+60000);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,19)});
 const [email,setEmail]=useState("");const [password,setPassword]=useState("");const [confirmationPhrase,setConfirmationPhrase]=useState("");const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 const [accessKey,setAccessKey]=useState("");const [accessKeyHash,setAccessKeyHash]=useState("");const [copied,setCopied]=useState(false);const [saved,setSaved]=useState(false);
 async function submit(e:React.FormEvent){e.preventDefault();setBusy(true);setMessage("");try{
  if(kind==="site_lock"&&!accessKey){
   const staged=await fetch("/api/prelaunch-key",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"prepare-lock"}),cache:"no-store"});
   const keyData=await staged.json();if(!staged.ok||!keyData.success)throw new Error(keyData.error||"Could not generate the new lock key.");
   setAccessKey(keyData.accessKey);setAccessKeyHash(keyData.accessKeyHash);setSaved(false);setMessage("New lock key generated. Copy and securely save it, then confirm below before scheduling the lock.");return;
  }
  if(kind==="site_lock"&&!saved){setMessage("Save the displayed key securely and tick the saved-key confirmation before continuing.");return;}
  const r=await fetch("/api/founder/operations",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind,executeAt:new Date(executeAt).toISOString(),...(isFounder?{confirmationPhrase}:{email,password}),payload:{},...(kind==="site_lock"?{accessKey,accessKeyHash,savedKeyConfirmed:saved}:{})})});
  const d=await r.json();if(!r.ok){const detail=Array.isArray(d.detail)?d.detail.filter((item:unknown)=>typeof item==="string").join(" | "):typeof d.detail==="string"?d.detail:"";throw new Error([d.error||"Could not request operation.",detail].filter(Boolean).join(" — "));}
  setMessage(kind==="site_lock"?"Lock scheduled/requested. The new key was emailed to the initiating operator and Founder. The lock takes effect only after confirmation and at the selected time.":"Confirmation email sent. Open its single-use link and re-enter your account password to authorize this operation.");
  setPassword("");if(kind==="site_lock"){setAccessKey("");setAccessKeyHash("");setSaved(false);}
 }catch(e){setMessage(e instanceof Error?e.message:"Request failed.");}finally{setBusy(false)}}
 async function copyKey(){try{await navigator.clipboard.writeText(accessKey);setCopied(true);}catch{setMessage("Clipboard unavailable. Select and copy the key manually.");}}
 return <form onSubmit={submit} className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
 <h2 className="text-lg font-semibold">{title}</h2><p className="text-sm text-[var(--text-secondary)]">{description}</p>
 {kind==="site_lock"&&<div className="space-y-3 rounded-xl border border-amber-400/30 bg-amber-400/5 p-4"><p className="text-sm font-semibold">New lock key required</p><p className="text-xs leading-5 text-[var(--text-secondary)]">A fresh key is generated for every lock. It does not become active until the lock executes. Existing device authorizations are revoked at that point.</p>{accessKey&&<><code className="block break-all rounded-lg bg-black/20 p-3 text-sm">{accessKey}</code><button type="button" onClick={()=>void copyKey()} className="rounded-lg border px-3 py-2 text-xs">{copied?"Copied":"Copy lock key"}</button><div className="space-y-2"><button type="button" onClick={()=>setSaved(value=>!value)} aria-pressed={saved} className={`w-full rounded-lg border px-4 py-3 text-sm font-semibold transition-colors ${saved?"border-emerald-500/50 bg-emerald-500/10 text-emerald-300":"border-amber-400/40 bg-amber-400/10 text-amber-200"}`}>{saved?"✓ Key saved — click to undo":"I have saved the key"}</button><p className="text-xs leading-5 text-[var(--text-secondary)]">Confirm only after copying the key somewhere secure. The key and operation details will be emailed to you and the Founder.</p></div></>}</div>}
 <label className="block text-sm">Authorized account email<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} className="mt-2 w-full rounded-lg border bg-[var(--bg-surface-2)] p-3"/></label>
 <label className="block text-sm">Authorized account password<input required type="password" value={password} onChange={e=>setPassword(e.target.value)} className="mt-2 w-full rounded-lg border bg-[var(--bg-surface-2)] p-3"/></label>
 <label className="block text-sm">Execution date and time<input required type="datetime-local" step={1} value={executeAt} onChange={e=>setExecuteAt(e.target.value)} className="mt-2 w-full rounded-lg border bg-[var(--bg-surface-2)] p-3"/></label>
 {allowImmediate&&<button type="button" onClick={()=>{const d=new Date();d.setMinutes(d.getMinutes()-d.getTimezoneOffset());setExecuteAt(d.toISOString().slice(0,19))}} className="text-left text-xs font-semibold text-cyan-300 underline">Set to now for immediate execution after confirmation</button>}
 <button disabled={busy} className="w-full rounded-xl bg-violet-700 px-4 py-3 font-semibold text-white disabled:opacity-50">{busy?"Processing…":kind==="site_lock"&&!accessKey?"Generate new lock key":kind==="site_lock"?"Confirm saved key and schedule lock":isFounder?"Confirm operation":"Request secure confirmation"}</button>
 {message&&<p role="status" className="text-sm text-[var(--text-secondary)]">{message}</p>}
 </form>;
}
