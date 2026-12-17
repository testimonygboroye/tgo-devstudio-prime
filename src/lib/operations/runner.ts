import ScheduledOperation from "@/models/ScheduledOperation";
import WebsiteAccessControl from "@/models/WebsiteAccessControl";
import User from "@/models/User";
import Role from "@/models/Role";
import { rolloverAnalytics } from "@/lib/analytics/periods";

export async function processDueOperation(operationKey?: string) {
 const now=new Date();
 const filter:Record<string,unknown>={status:"scheduled",executeAt:{$lte:now}};
 if(operationKey)filter.operationKey=operationKey;
 const operation=await ScheduledOperation.findOneAndUpdate(filter,{$set:{status:"processing",processingStartedAt:now}},{sort:{executeAt:1},new:true});
 if(!operation)return {processed:0};
 try {
  if(operation.kind==="analytics_rollover"){
   const result=await rolloverAnalytics(operation.createdBy,"scheduled");
   operation.payload={...operation.payload,result};
  }else if(operation.kind==="site_lock"||operation.kind==="site_unlock"){
   await WebsiteAccessControl.findOneAndUpdate({},{$set:{mode:operation.kind==="site_lock"?"locked":"unlocked",changedAt:now,changedBy:operation.createdBy,operationId:operation.operationKey}},{upsert:true,new:true});
  }else if(operation.kind==="account_deletion"){
   const ids=Array.isArray((operation.payload as any)?.userIds)?(operation.payload as any).userIds:[];
   const founderRole=await Role.findOne({isFounderRole:true}).select("_id").lean();
   if(!founderRole?._id)throw new Error("Founder role could not be resolved; account deletion was blocked.");
   const safeIds=ids.filter((id:string)=>typeof id==="string"&&/^[a-f0-9]{24}$/i.test(id));
   await User.updateMany({_id:{$in:safeIds},role:{$ne:founderRole._id}},{$inc:{refreshTokenVersion:1}});
   await User.deleteMany({_id:{$in:safeIds},role:{$ne:founderRole._id}});
  }
  operation.status="completed";operation.completedAt=new Date();await operation.save();
  return {processed:1,operationKey:operation.operationKey,status:"completed"};
 }catch(error){
  operation.status="failed";operation.lastError=error instanceof Error?error.message.slice(0,1000):"Operation failed.";await operation.save();
  throw error;
 }
}
