import type { Metadata } from "next";
import Image from "next/image";
import { connectToDatabase } from "@/lib/db";
import PrelaunchControl from "@/models/PrelaunchControl";
import { getPublicSiteSettings } from "@/lib/publicSite/getPublicSiteSettings";
import { PRELAUNCH_DEFAULTS } from "@/lib/prelaunch/defaults";
import FounderDeviceAccessForm from "./FounderDeviceAccessForm";
export const metadata:Metadata={title:"Private Website Access | TGO DevStudio",robots:{index:false,follow:false}};
export const dynamic="force-dynamic";
export default async function FounderDeviceAccessPage({searchParams}:{searchParams:Promise<{next?:string}>}){
 const [params,site]=await Promise.all([searchParams,getPublicSiteSettings()]);
 await connectToDatabase();const saved=await PrelaunchControl.findOne().lean();
 const content={...PRELAUNCH_DEFAULTS.content,...((saved?.content as Record<string,unknown>)||{})} as Record<string,unknown>;
 if(String(content.accessTitle||"").toLowerCase().includes("founder"))content.accessTitle=PRELAUNCH_DEFAULTS.content.accessTitle;
 if(String(content.accessDescription||"").toLowerCase().includes("founder account password"))content.accessDescription=PRELAUNCH_DEFAULTS.content.accessDescription;
 if(String(content.accessButtonLabel||"").toLowerCase().includes("founder"))content.accessButtonLabel=PRELAUNCH_DEFAULTS.content.accessButtonLabel;
 const next=params.next?.startsWith("/")&&!params.next.startsWith("//")?params.next:"/";
 return <main className="min-h-screen bg-[#080d20] px-5 py-14 text-white"><div className="mx-auto flex min-h-[75vh] max-w-lg flex-col justify-center">
 <div className="mb-8 flex items-center gap-3"><Image src={String(site?.logoUrl||content.logoUrl||"/logo.png")} alt={String(site?.logoAlt||content.logoAlt||"TGO DevStudio logo")} width={46} height={52} unoptimized/><span className="text-xs tracking-[.22em] text-cyan-300">TGO DEVSTUDIO · PRIVATE TEAM ACCESS</span></div>
 <section className="border border-white/10 bg-white/[.035] p-7 sm:p-10"><p className="text-xs tracking-[.2em] text-violet-300">AUTHORISED ACCESS</p><h1 className="mt-3 text-3xl font-semibold">{String(content.accessTitle||"Private access")}</h1><p className="mt-4 text-sm leading-7 text-slate-300">{String(content.accessDescription||"")}</p><FounderDeviceAccessForm nextPath={next} buttonLabel={String(content.accessButtonLabel||"Unlock this device")}/></section>
 <p className="mt-6 text-center text-xs leading-6 text-slate-500">Access is available with the shared private access key or the current Founder account password. These credentials only unlock this website on this device; they do not sign you into any Founder, team or client account. This device remains authorised until the Founder resets device access in the admin Prelaunch settings.</p>
 </div></main>;
}