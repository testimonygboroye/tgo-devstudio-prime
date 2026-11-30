import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { connectToDatabase } from "@/lib/db";
import PrelaunchControl from "@/models/PrelaunchControl";

const PRELAUNCH_PATH="/prelaunch", LOCKED_PATH="/page-locked", ACCESS_PATH="/preview-access";
const ACCESS_API="/api/prelaunch-device-access", COOKIE="tgo_founder_device_access";
function isAsset(path:string){return path.startsWith("/_next/")||["/favicon.ico","/robots.txt","/sitemap.xml","/manifest.json","/opengraph-image","/twitter-image"].includes(path)||/\.(?:avif|css|gif|ico|jpe?g|js|map|png|svg|txt|webp|woff2?|ttf|xml)$/i.test(path);}
export async function proxy(request:NextRequest){
 if(process.env.PRELAUNCH_GATE_ENABLED==="false")return NextResponse.next();
 const {pathname}=request.nextUrl;
 if(pathname===PRELAUNCH_PATH||pathname.startsWith(PRELAUNCH_PATH+"/")||pathname===LOCKED_PATH||pathname===ACCESS_PATH||pathname.startsWith(ACCESS_PATH+"/")||pathname===ACCESS_API||pathname.startsWith("/api/")||isAsset(pathname))return NextResponse.next();
 const token=request.cookies.get(COOKIE)?.value, secret=process.env.JWT_ACCESS_SECRET;
 if(token&&secret){try{
  const payload=jwt.verify(token,secret,{algorithms:["HS256"],issuer:"tgo-devstudio",audience:"tgo-devstudio-site"}) as {scope?:string;version?:number};
  if(payload.scope==="founder-device"&&Number.isInteger(payload.version)){
   await connectToDatabase();const current=await PrelaunchControl.findOne().select("deviceAccessVersion").lean();
   if(current&&current.deviceAccessVersion===payload.version){const response=NextResponse.next();response.cookies.set(COOKIE,token,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/",maxAge:60*60*24*400});return response;}
  }
 }catch{/* invalid or revoked device token */}}
 const destination=new URL(LOCKED_PATH,request.url);destination.searchParams.set("next",pathname+request.nextUrl.search);
 const response=NextResponse.redirect(destination,307);response.headers.set("X-Robots-Tag","noindex, nofollow");return response;
}
export const config={matcher:["/((?!_next/static|_next/image).*)"]};