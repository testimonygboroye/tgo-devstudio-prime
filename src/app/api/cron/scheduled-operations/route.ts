import { NextRequest, NextResponse } from "next/server";
import { authorizePlatformCron } from "@/lib/platform/cronAuth";
import { connectToDatabase } from "@/lib/db";
import { expireUnconfirmedOperations, notifyUpcomingOperations, processDueOperations } from "@/lib/operations/runner";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export async function GET(request:NextRequest){
 if(!(await authorizePlatformCron(request)))return NextResponse.json({error:"Unauthorized."},{status:401});
 try{await connectToDatabase();const expired=await expireUnconfirmedOperations();const notifications=await notifyUpcomingOperations();const result=await processDueOperations(25);return NextResponse.json({status:"ok",expired,notifications,...result})}
 catch(error){console.error("[Scheduled Operations] execution failed",error);return NextResponse.json({status:"error",error:error instanceof Error?error.message:"Execution failed."},{status:500})}
}
