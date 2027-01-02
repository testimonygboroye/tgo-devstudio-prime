import {NextRequest,NextResponse} from "next/server";
import {connectToDatabase} from "@/lib/db";
import {getAuthenticatedSession} from "@/lib/auth/session";
import {unauthorizedResponse,forbiddenResponse,requireAnyContentPermission} from "@/lib/auth/authorize";
import MediaCollection from "@/models/MediaCollection";\nimport MediaAsset from "@/models/MediaAsset";
import LaunchSettings from "@/models/LaunchSettings";
import cloudinary from "@/lib/cloudinary";
export async function POST(request:NextRequest){
 const session=await getAuthenticatedSession(request);if(!session)return unauthorizedResponse();
 if(!session.role.isFounderRole&&!session.role.canManageUsers&&!requireAnyContentPermission(session,"homeSettings"))return forbiddenResponse("You do not have permission to delete media.");
 let body:any;try{body=await request.json()}catch{return NextResponse.json({status:"error",message:"Invalid request body."},{status:400})}
 const publicId=String(body.publicId||"");const resourceType=body.resourceType==="video"?"video":"image";
 if(!publicId.startsWith("tgo-devstudio-prime/")||publicId.length>500)return NextResponse.json({status:"error",message:"Only media owned by the TGO media library can be deleted here."},{status:400});
 try{
  const result=await cloudinary.uploader.destroy(publicId,{resource_type:resourceType,invalidate:true});
  if(result.result!=="ok"&&result.result!=="not found")throw new Error("Cloudinary did not confirm deletion.");
  await connectToDatabase();
  await MediaAsset.findOneAndUpdate({publicId},{$set:{status:"deleted",deletedAt:new Date()}},{new:true});\n  const refs=await MediaCollection.updateMany({},{$pull:{items:{publicId}}});
  const legacy=await LaunchSettings.findOne();if(legacy){for(const field of ["videoUrl","flyerUrl","afterLaunchVideoUrl","afterLaunchFlyerUrl"] as const){if(typeof legacy[field]==="string"&&legacy[field].includes(publicId))legacy[field]="";}await legacy.save();}
  return NextResponse.json({status:"ok",message:"Media asset archived and all collection references removed. The original Cloudinary object is retained for recovery.",cloudinary:result.result,updatedCollections:refs.modifiedCount});
 }catch(error){console.error("[Media delete]",error);return NextResponse.json({status:"error",message:"Asset deletion or reference cleanup failed. Check the media library and Cloudinary before retrying; some cleanup may already have completed."},{status:502})}
}
