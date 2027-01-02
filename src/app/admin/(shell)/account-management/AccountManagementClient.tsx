"use client";
import {useEffect,useState} from "react";
type Account={_id:string;name:string;email:string;accountType?:string;role?:{name:string;isFounderRole?:boolean}};

async function fetchAccounts(signal?:AbortSignal):Promise<Account[]>{
 const options:RequestInit={cache:"no-store",credentials:"same-origin"};
 if(signal) options.signal=signal;
 const response=await fetch("/api/founder/accounts",options);
 const data=await response.json().catch(()=>({} as {error?:string;users?:Account[]}));
 if(!response.ok) throw new Error(data.error||`Could not load accounts (HTTP ${response.status}). The server returned no readable JSON response.`);
 return Array.isArray(data.users)?data.users:[];
}
export default function AccountManagementClient({isFounder}:{isFounder:boolean}){
 const [accounts,setAccounts]=useState<Account[]>([]);
 const [ids,setIds]=useState<string[]>([]);
 const [confirmationPhrase,setConfirmationPhrase]=useState("");
 const [message,setMessage]=useState("");
 const [busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(true);
 useEffect(()=>{
  const controller=new AbortController();
  void fetchAccounts(controller.signal)
   .then(setAccounts)
   .catch(error=>{
    if(!controller.signal.aborted) setMessage(error instanceof Error?error.message:"Could not load accounts.");
   })
   .finally(()=>{
    if(!controller.signal.aborted) setLoading(false);
   });
  return ()=>controller.abort();
 },[]);
 const eligible=accounts.filter(a=>!a.role?.isFounderRole);
 async function request(e:React.FormEvent){
  e.preventDefault();if(!ids.length){setMessage("Select at least one account.");return}
  setBusy(true);setMessage("");
  try{
   const r=await fetch("/api/founder/operations",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind:"account_deletion",executeAt:new Date().toISOString(),...(isFounder?{confirmationPhrase}:{}),payload:{userIds:ids}})});
   const d=await r.json().catch(()=>({} as {error?:string;status?:string;result?:{result?:{deleted?:number};deleted?:number}}));if(!r.ok)throw new Error(d.error||`Account deletion request failed (HTTP ${r.status}). The server returned no readable JSON response.`);
   if(d.status==="executed"||d.status==="completed"){
    const deleted=Number(d.result?.result?.deleted??d.result?.deleted??0);
    setMessage("Account deletion completed. "+deleted+" account(s) deleted. Refreshing the account list.");
    setIds([]);setConfirmationPhrase("");setLoading(true);try{setAccounts(await fetchAccounts())}catch(error){setMessage(error instanceof Error?error.message:"Could not refresh accounts.")}
   }else{
    setMessage("Secure approval request sent to the Founder. Open the single-use confirmation link in the Founder email to authenticate and approve deletion.");
    setIds([]);setConfirmationPhrase("");
   }
  }catch(e){setMessage(e instanceof Error?e.message:"Account deletion request failed.")}
  finally{setBusy(false);setLoading(false)}
 }
 return <div className="min-w-0 w-full max-w-full space-y-5 overflow-hidden">
  <div className="flex min-w-0 flex-wrap items-center gap-2"><button type="button" onClick={()=>setIds(eligible.map(a=>a._id))} className="rounded-lg border px-3 py-2 text-sm">Select all eligible</button><button type="button" onClick={()=>setIds([])} className="rounded-lg border px-3 py-2 text-sm">Clear selection</button><span className="p-2 text-sm">{ids.length} selected</span></div>
  <div className="grid min-w-0 grid-cols-1 gap-2">{loading?<p className="rounded-xl border p-4 text-sm">Loading accounts…</p>:accounts.map(a=><label key={a._id} className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:flex"><input type="checkbox" disabled={Boolean(a.role?.isFounderRole)} checked={ids.includes(a._id)} onChange={e=>setIds(v=>e.target.checked?[...v,a._id]:v.filter(x=>x!==a._id))}/><span className="min-w-0 break-words sm:flex-1"><b className="block break-words">{a.name}</b><span className="block break-all text-xs text-[var(--text-muted)]">{a.email}</span></span><span className="col-start-2 min-w-0 break-words text-xs sm:col-auto">{a.role?.isFounderRole?"Founder · protected":a.accountType||"staff"}</span></label>)}</div>
  <form onSubmit={request} className="min-w-0 space-y-3 rounded-xl border border-red-500/30 p-3 sm:p-4">
   <div><h2 className="font-semibold">Protected account deletion</h2><p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">{isFounder?"Founder approval uses the visible confirmation phrase. No email or password is requested on this page.":"Your permission is checked and a single-use approval link is sent to the Founder. The Founder authenticates with their own email and password on the secure confirmation page."}</p></div>
   {isFounder&&<label className="block text-sm font-medium">Confirmation phrase — type exactly: <strong className="mt-1 block font-mono text-red-300">CONFIRM ACCOUNT DELETION</strong><input required type="text" autoComplete="off" value={confirmationPhrase} onChange={e=>setConfirmationPhrase(e.target.value.toUpperCase())} placeholder="CONFIRM ACCOUNT DELETION" className="mt-2 w-full rounded-lg border bg-[var(--bg-surface-2)] p-3 uppercase"/></label>}
   <button type="submit" disabled={!ids.length||busy||loading||(isFounder&&confirmationPhrase.trim()!=="CONFIRM ACCOUNT DELETION")} className="w-full rounded-lg bg-red-700 p-3 font-semibold text-white disabled:opacity-40">{busy?"Processing…":isFounder?"Confirm and delete selected accounts":"Request Founder approval for deletion"}</button>
   {message&&<p role="status" className="text-sm">{message}</p>}
  </form>
 </div>;
}
