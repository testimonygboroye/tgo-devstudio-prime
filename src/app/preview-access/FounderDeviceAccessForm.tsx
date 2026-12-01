"use client";
import {FormEvent,useState} from "react";
import {useRouter} from "next/navigation";
export default function FounderDeviceAccessForm({nextPath,buttonLabel}:{nextPath:string;buttonLabel:string}){
 const [accessKey,setAccessKey]=useState(""),[founderPassword,setFounderPassword]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const router=useRouter();
 async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError("");try{
  const r=await fetch("/api/prelaunch-device-access",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({accessKey,founderPassword}),cache:"no-store"});
  const d=await r.json();if(!r.ok)throw new Error(d.error||"Access could not be verified.");
  router.replace(nextPath.startsWith("/")&&!nextPath.startsWith("//")?nextPath:"/");router.refresh();
 }catch(e){setError(e instanceof Error?e.message:"Access verification failed.");}finally{setBusy(false);}}
 const input="min-h-12 w-full border border-white/15 bg-[#0b122b] px-4 text-white outline-none focus:border-cyan-300";
 return <form onSubmit={submit} className="mt-8 space-y-4">
  <div><label htmlFor="private-access-key" className="mb-2 block text-sm font-medium">Private access key</label><input id="private-access-key" type="password" autoComplete="off" value={accessKey} onChange={e=>setAccessKey(e.target.value)} className={input} placeholder="Enter your authorised private key"/></div>
  <div className="flex items-center gap-3 py-1 text-[11px] tracking-[.18em] text-slate-500"><span className="h-px flex-1 bg-white/10"/><span>OR FOUNDER PASSWORD</span><span className="h-px flex-1 bg-white/10"/></div>
  <div><label htmlFor="founder-password" className="mb-2 block text-sm font-medium">Current Founder account password</label><input id="founder-password" type="password" autoComplete="current-password" value={founderPassword} onChange={e=>setFounderPassword(e.target.value)} className={input} placeholder="Enter the current Founder password"/></div>
  {error&&<p role="alert" className="text-sm leading-6 text-rose-300">{error}</p>}
  <button disabled={busy||(!accessKey&&!founderPassword)} className="min-h-12 w-full bg-violet-600 px-5 font-semibold disabled:opacity-50">{busy?"Verifying access…":buttonLabel}</button>
 </form>;
}