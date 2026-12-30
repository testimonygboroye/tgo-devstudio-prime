import { NextResponse } from "next/server";
import { getPublicSiteSettings } from "@/lib/publicSite/getPublicSiteSettings";
export const dynamic="force-dynamic";
export async function GET(){
 const settings=await getPublicSiteSettings();const logo=settings?.logoUrl||"/logo.png";
 return NextResponse.json({id:"/",name:settings?.brandName||"TGO DevStudio",short_name:"TGO",description:settings?.siteDescription||"TGO DevStudio",start_url:"/?source=pwa",scope:"/",display:"standalone",orientation:"any",background_color:"#0A102A",theme_color:"#0A102A",categories:["business","productivity"],icons:[{src:logo,sizes:"192x192",type:"image/png",purpose:"any"},{src:logo,sizes:"512x512",type:"image/png",purpose:"any maskable"}]},{headers:{"Cache-Control":"public, max-age=60, stale-while-revalidate=120"}});
}
