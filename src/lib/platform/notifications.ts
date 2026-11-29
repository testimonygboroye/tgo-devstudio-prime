import { connectToDatabase } from "@/lib/db";
import PlatformNotification from "@/models/PlatformNotification";
import type { Types } from "mongoose";
import { sanitizePlatformMetadata } from "@/platform/audit/sanitize";
import User from "@/models/User";
import Role from "@/models/Role";
import { sendAdminPush } from "@/lib/push/server";
export interface CreatePlatformNotificationInput { recipientId:string|Types.ObjectId; category:string; title:string; body:string; href?:string; actionLabel?:string; priority?:"low"|"normal"|"high"|"urgent"; requiresAction?:boolean; dedupeKey?:string; sourceType?:string; sourceId?:string; metadata?:Record<string,unknown>; }
export async function createPlatformNotification(input:CreatePlatformNotificationInput){
 await connectToDatabase();
 const safeHref=input.href&&input.href.startsWith("/")&&!input.href.startsWith("//")?input.href:undefined;
 const safe={...input,href:safeHref,metadata:sanitizePlatformMetadata(input.metadata||{}) as Record<string,unknown>};
 let notification;
 if(input.dedupeKey){
  const existing=await PlatformNotification.findOne({recipientId:input.recipientId,dedupeKey:input.dedupeKey});
  if(existing)return existing;
 }
 try{
  notification=await PlatformNotification.create(safe);
 }catch(error){
  const duplicate=error&&typeof error==="object"&&"code" in error&&Number(error.code)===11000;
  if(input.dedupeKey&&duplicate){
   const existing=await PlatformNotification.findOne({recipientId:input.recipientId,dedupeKey:input.dedupeKey});
   if(existing)return existing;
  }
  throw error;
 }
 const conversationId=typeof safe.metadata?.conversationId==="string"?safe.metadata.conversationId:undefined;
 void sendAdminPush({
  title:input.title.slice(0,180),
  body:input.body.slice(0,1200),
  url:safeHref||"/",
  category:input.category,
  tag:input.dedupeKey||String(notification._id),
  ...(conversationId?{conversationId}:{}),
 },String(input.recipientId)).catch(error=>console.error("[Notifications] Push delivery failed:",error));
 return notification;
}
export async function notifyUser(id:string|Types.ObjectId,input:Omit<CreatePlatformNotificationInput,"recipientId">){const recipientId=String(id);if(!/^[a-f0-9]{24}$/i.test(recipientId))return null;return createPlatformNotification({...input,recipientId});}
export async function notifyUsers(ids:Array<string|Types.ObjectId>,input:Omit<CreatePlatformNotificationInput,"recipientId">){const unique=[...new Set(ids.map(String))].filter(id=>/^[a-f0-9]{24}$/i.test(id));return Promise.all(unique.map(recipientId=>createPlatformNotification({...input,recipientId})));}
export async function notifyRole(roleSlug:string,input:Omit<CreatePlatformNotificationInput,"recipientId">){await connectToDatabase();const role=await Role.findOne({slug:roleSlug}).select("_id").lean();if(!role)return[];const users=await User.find({role:role._id,accountType:"staff",isBanned:false}).select("_id").lean();return notifyUsers(users.map(u=>u._id),input);}
export async function notifyAccountType(accountType:"staff"|"client",input:Omit<CreatePlatformNotificationInput,"recipientId">){await connectToDatabase();const users=await User.find({accountType,isBanned:false}).select("_id").lean();return notifyUsers(users.map(u=>u._id),input);}

const NOTIFICATION_PERMISSION_BY_CATEGORY:Record<string,string>={
 "recruitment-application":"jobApplications",
 "consultation-request":"consultations",
 "client-project-request":"projectChanges",
 "project-change-request":"projectChanges",
 "client-project-review":"reviews",
 "testimonial-review":"reviews",
 "customer-support":"customerSupport",
 "customer-support-reply":"customerSupport",
 "customer-support-status":"customerSupport",
 "support-assignment":"customerSupport",
 "support-escalation":"customerSupport",
 "customer-enquiry":"contactSubmissions",
 "ai-task-completed":"aiWorkforce",
 "ai-task-failed":"aiWorkforce",
 "ai-approval":"aiWorkforce",
 "payment-failed":"finance",
 "payment-confirmed":"finance",
 "payment-received":"finance",
 "refund-failed":"finance",
 "refund-processed":"finance",
};
export async function notifyFounders(input:Omit<CreatePlatformNotificationInput,"recipientId">){
 await connectToDatabase();
 const permissionKey=NOTIFICATION_PERMISSION_BY_CATEGORY[input.category];
 const roleFilter:Record<string,unknown>={$or:[{isFounderRole:true}]};
 if(permissionKey)roleFilter.$or=[{isFounderRole:true},{[`contentPermissions.${permissionKey}.viewAnalytics`]:true}];
 const roles=await Role.find(roleFilter).select("_id").lean();
 if(!roles.length)return[];
 const users=await User.find({role:{$in:roles.map(role=>role._id)},accountType:"staff",isBanned:false}).select("_id").lean();
 return notifyUsers(users.map(user=>user._id),input);
}
