import {NextRequest,NextResponse} from "next/server";
import jwt from "jsonwebtoken";
import {timingSafeEqual} from "node:crypto";
import {connectToDatabase} from "@/lib/db";
import User from "@/models/User";
import {verifyPassword} from "@/lib/auth/passwords";
import PrelaunchControl from "@/models/PrelaunchControl";
export const runtime="nodejs";
const COOKIE="tgo_founder_device_access";
function safeEqual(a:string,b:string){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
export async function POST(req:NextRequest){
 const secret=process.env.JWT_ACCESS_SECRET;
 if(!secret)return NextResponse.json({error:"Private access verification is temporarily unavailable."},{status:503});
 let body:any;try{body=await req.json();}catch{return NextResponse.json({error:"Invalid request."},{status:400});}
 const accessKey=typeof body.accessKey==="string"?body.accessKey:"";
 const email=typeof body.email==="string"?body.email.trim().toLowerCase():"";
 const password=typeof body.password==="string"?body.password:"";
 let authorised=false;
 // A valid private access key may be used by an explicitly authorised collaborator.
 const configuredKey=process.env.PRELAUNCH_ACCESS_KEY||"";
 if(accessKey&&configuredKey&&safeEqual(accessKey,configuredKey))authorised=true;
 // Active, non-banned staff accounts are also eligible for team access.
 if(!authorised&&email&&password&&password.length<=256){
  await connectToDatabase();
  const member=await User.findOne({email,accountType:"staff",isBanned:{$ne:true}}).select("+passwordHash");
  if(member&&!(member.lockUntil&&member.lockUntil.getTime()>Date.now())){
   const valid=await verifyPassword(password,member.passwordHash);
   if(valid){
    member.failedLoginAttempts=0;member.lockUntil=undefined;await member.save();authorised=true;
   }else{
    member.failedLoginAttempts=(member.failedLoginAttempts||0)+1;
    if(member.failedLoginAttempts>=5){member.failedLoginAttempts=0;member.lockUntil=new Date(Date.now()+15*60*1000);}
    await member.save();
   }
  }
 }
 if(!authorised)return NextResponse.json({error:"The access key or team account details could not be verified. Use an authorised key or an active team account."},{status:401});
 await connectToDatabase();
 const control=await PrelaunchControl.findOneAndUpdate({},{$setOnInsert:{deviceAccessVersion:1}},{upsert:true,new:true});
 const token=jwt.sign({scope:"founder-device",version:control.deviceAccessVersion},secret,{algorithm:"HS256",issuer:"tgo-devstudio",audience:"tgo-devstudio-site"});
 const response=NextResponse.json({success:true});
 response.cookies.set(COOKIE,token,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/",maxAge:60*60*24*400});
 return response;
}