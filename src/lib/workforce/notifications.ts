import {Types} from "mongoose";
import User from "@/models/User";
import Role from "@/models/Role";
import {notifyUser,notifyUsers} from "@/lib/platform/notifications";
type NotificationInput={title:string;body:string;href:string;category?:string;dedupeKey:string;metadata?:Record<string,unknown>};
export async function notifyWorkforceEmployee(userId:Types.ObjectId|string,input:NotificationInput){
 return notifyUser(userId,{category:input.category||"workforce",title:input.title,body:input.body,href:input.href,dedupeKey:input.dedupeKey,metadata:input.metadata});
}
export async function notifyWorkforceAdmins(input:NotificationInput){
 const roles=await Role.find({$or:[{isFounderRole:true},{canManageUsers:true}]}).select("_id").lean();
 if(!roles.length)return [];
 const users=await User.find({role:{$in:roles.map(x=>x._id)},accountType:{$ne:"client"},isBanned:false}).select("_id").lean();
 if(!users.length)return [];
 return notifyUsers(users.map(user=>user._id),{category:input.category||"workforce",title:input.title,body:input.body,href:input.href,dedupeKey:input.dedupeKey,metadata:input.metadata});
}
