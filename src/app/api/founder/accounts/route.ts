import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { unauthorizedResponse, forbiddenResponse } from "@/lib/auth/authorize";
import User from "@/models/User";
export const dynamic="force-dynamic";
export async function GET(request:NextRequest){
 const session=await getAuthenticatedSession(request);if(!session)return unauthorizedResponse();
 if(!session.role.isFounderRole&&!session.role.featurePermissions?.includes("founder.accounts.delete"))return forbiddenResponse("Account management permission required.");
 await connectToDatabase();
 const users=await User.find().select("name email accountType role createdAt").populate("role","name slug isFounderRole").sort({createdAt:-1}).lean();
 return NextResponse.json({status:"ok",users},{headers:{"Cache-Control":"no-store"}});
}
