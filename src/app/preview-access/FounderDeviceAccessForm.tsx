"use client";
import {FormEvent,useState} from "react";
import {useRouter} from "next/navigation";
export default function FounderDeviceAccessForm({nextPath,buttonLabel}:{nextPath:string;buttonLabel:string}){
 const [accessKey,setAccessKey]=useState(""),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const router=useRouter();
 async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError("");try{
  const r=await fetch("/api/prelaunch-device-access",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({accessKey,email,password}),cache:"no-store"});
  const d=await r.json();if(!r.ok)throw new Error(d.error||"Access could not be verified.");
  router.replace(nextPath.startsWith("/")&&!nextPath.startsWith("//")?nextPath:"/");router.refresh();
 }catch(e){setError(e instanceof Error?e.message:"Access verification failed.");}finally{setBusy(false);}}
 const input="min-h-12 w-full border border-white/15 bg-[#0b122b] px-4 text-white outline-none focus:border-cyan-300";
 return <form onSubmit={submit} className="mt-8 space-y-4">
  <div><label htmlFor="private-access-key" className="mb-2 block text-sm font-medium">Private access key</label><input id="private-access-key" type="password" autoComplete="off" value={accessKey} onChange={e=>setAccessKey(e.target.value)} className={input} placeholder="Enter your authorised private key"/></div>
  <div className="flex items-center gap-3 py-1 text-[11px] tracking-[.18em] text-slate-500"><span className="h-px flex-1 bg-white/10"/><span>OR TEAM MEMBER SIGN-IN</span><span className="h-px flex-1 bg-white/10"/></div>
  <div><label htmlFor="team-email" className="mb-2 block text-sm font-medium">Team email address</label><input id="team-email" type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} className={input} placeholder="Your authorised team email"/></div>
  <div><label htmlFor="team-password" className="mb-2 block text-sm font-medium">Team account password</label><input id="team-password" type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} className={input} placeholder="Your team account password"/></div>
  {error&&<p role="alert" className="text-sm leading-6 text-rose-300">{error}</p>}
  <button disabled={busy||(!accessKey&&(!email||!password))} className="min-h-12 w-full bg-violet-600 px-5 font-semibold disabled:opacity-50">{busy?"Verifying access…":buttonLabel}</button>
 </form>;
}