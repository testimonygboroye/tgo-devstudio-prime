import {NextRequest,NextResponse} from "next/server";
import jwt from "jsonwebtoken";
import {timingSafeEqual, createHash} from "node:crypto";
import {connectToDatabase} from "@/lib/db";
import User from "@/models/User";
import Role from "@/models/Role";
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
 const founderPassword=typeof body.founderPassword==="string"?body.founderPassword:"";
 let authorised=false;
 // The shared private key is only a website gate credential; it never creates an admin/client session.
 const configuredKey=process.env.PRELAUNCH_ACCESS_KEY||"";
 if(accessKey){
  await connectToDatabase();
  const activeControl=await PrelaunchControl.findOne().select("+accessKeyHash").lean();
  const activeHash=typeof activeControl?.accessKeyHash==="string"?activeControl.accessKeyHash:"";
  // Once the Founder rotates the key, the stored hash supersedes the bootstrap environment key.
  if(activeHash){
   const suppliedHash=createHash("sha256").update(accessKey).digest("hex");
   if(safeEqual(suppliedHash,activeHash))authorised=true;
  }else if(configuredKey&&safeEqual(accessKey,configuredKey))authorised=true;
 }
 // Alternatively, verify only against the account assigned the Founder role.
 if(!authorised&&founderPassword&&founderPassword.length<=256){
  await connectToDatabase();
  const founderRole=await Role.findOne({isFounderRole:true}).select("_id");
  const founder=founderRole?await User.findOne({role:founderRole._id,accountType:"staff",isBanned:{$ne:true}}).select("+passwordHash"):null;
  if(founder&&!(founder.lockUntil&&founder.lockUntil.getTime()>Date.now())){
   const valid=await verifyPassword(founderPassword,founder.passwordHash);
   if(valid){founder.failedLoginAttempts=0;founder.lockUntil=undefined;await founder.save();authorised=true;}
   else{founder.failedLoginAttempts=(founder.failedLoginAttempts||0)+1;if(founder.failedLoginAttempts>=5){founder.failedLoginAttempts=0;founder.lockUntil=new Date(Date.now()+15*60*1000);}await founder.save();}
  }
 }
 if(!authorised)return NextResponse.json({error:"The private access key or Founder password is incorrect. Please try again."},{status:401});
 await connectToDatabase();
 const control=await PrelaunchControl.findOneAndUpdate({},{$setOnInsert:{deviceAccessVersion:1}},{upsert:true,new:true});
 const version=Number.isInteger(control.deviceAccessVersion)?control.deviceAccessVersion:1;
 if(control.deviceAccessVersion!==version){control.deviceAccessVersion=version;await control.save();}
 const token=jwt.sign({scope:"founder-device",version},secret,{algorithm:"HS256",issuer:"tgo-devstudio",audience:"tgo-devstudio-site"});
 const response=NextResponse.json({success:true});
 response.cookies.set(COOKIE,token,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/",maxAge:60*60*24*365*10});
 return response;
}