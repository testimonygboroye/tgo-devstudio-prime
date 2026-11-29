import {redirect} from "next/navigation";
import {getServerSession} from "@/lib/auth/serverSession";
import {getAdminBasePath} from "@/lib/adminPath";
import AdminShellLayout from "../(shell)/layout";
import NotificationCentre from "@/components/shared/NotificationCentre";
import PushNotificationSetup from "@/components/admin/PushNotificationSetup";
export const dynamic="force-dynamic";
export default async function AdminNotificationsPage(){const s=await getServerSession();if(!s)redirect(getAdminBasePath()+"/login");if(s.user.accountType==="client")redirect("/client/login");return <AdminShellLayout><div className="space-y-4"><PushNotificationSetup/><NotificationCentre homeHref={getAdminBasePath()+"/dashboard"}/></div></AdminShellLayout>;}
