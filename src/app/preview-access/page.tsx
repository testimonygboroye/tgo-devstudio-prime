import type { Metadata } from "next";
import Image from "next/image";
import { getPublicSiteSettings } from "@/lib/publicSite/getPublicSiteSettings";
import FounderDeviceAccessForm from "./FounderDeviceAccessForm";
import { PRELAUNCH_DEFAULTS } from "@/lib/prelaunch/defaults";
export const metadata:Metadata={title:"Founder Website Access | TGO DevStudio",robots:{index:false,follow:false}};
export default async function FounderDeviceAccessPage({searchParams}:{searchParams:Promise<{next?:string}>}){
 const [params,site]=await Promise.all([searchParams,getPublicSiteSettings()]);
 const next=params.next?.startsWith("/")&&!params.next.startsWith("//")?params.next:"/";
 const c=PRELAUNCH_DEFAULTS.content;
 return <main className="min-h-screen bg-[#080d20] px-5 py-14 text-white"><div className="mx-auto flex min-h-[75vh] max-w-lg flex-col justify-center">
 <div className="mb-8 flex items-center gap-3"><Image src={site?.logoUrl||c.logoUrl} alt={site?.logoAlt||c.logoAlt} width={46} height={52} unoptimized/><span className="text-xs tracking-[.22em] text-cyan-300">TGO DEVSTUDIO · FOUNDER ACCESS</span></div>
 <section className="border border-white/10 bg-white/[.035] p-7 sm:p-10"><p className="text-xs tracking-[.2em] text-violet-300">DEVICE AUTHORISATION</p><h1 className="mt-3 text-3xl font-semibold">{c.accessTitle}</h1><p className="mt-4 text-sm leading-7 text-slate-300">{c.accessDescription}</p><FounderDeviceAccessForm nextPath={next}/></section>
 <p className="mt-6 text-center text-xs leading-6 text-slate-500">Only the current Founder account password is accepted. This device stays authorised until device access is reset in the admin Prelaunch settings.</p>
 </div></main>;
}