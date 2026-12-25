import {redirect} from "next/navigation";
import {getServerSession} from "@/lib/auth/serverSession";
import {getAdminBasePath} from "@/lib/adminPath";
import FounderOperationsClient from "@/app/admin/(shell)/founder-operations/FounderOperationsClient";
export const dynamic="force-dynamic";
export default async function ScheduledAccessOperationsPage(){
 const session=await getServerSession();
 if(!session)redirect(getAdminBasePath()+"/login");
 if(!session.role.isFounderRole&&!session.role.featurePermissions?.some((permission:string)=>["founder.operations.manage","founder.website.access.manage","founder.website.access.schedule"].includes(permission)))redirect(getAdminBasePath()+"/dashboard");
 return <main className="mx-auto max-w-[1440px] space-y-6 pb-10"><header className="admin-page-header"><p className="admin-eyebrow">Website & Creative Studio · Access governance</p><h1 className="admin-page-title mt-3">Scheduled Access Operations</h1><p className="admin-page-description mt-3">Review, edit, revoke and monitor scheduled website locks and unlocks. Analytics rollover schedules remain in Visitor Analytics → Analytics Rollover.</p></header><FounderOperationsClient kind="website_access"/></main>;
}
