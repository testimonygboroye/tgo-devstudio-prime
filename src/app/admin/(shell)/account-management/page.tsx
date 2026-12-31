import {redirect} from "next/navigation";
import {getServerSession} from "@/lib/auth/serverSession";
import {getAdminBasePath} from "@/lib/adminPath";
import AccountManagementClient from "./AccountManagementClient";
export const dynamic="force-dynamic";
export default async function AccountManagementPage(){const session=await getServerSession();if(!session)redirect(getAdminBasePath()+"/login");if(!session.role.isFounderRole&&!session.role.featurePermissions?.includes("founder.accounts.delete"))redirect(getAdminBasePath()+"/dashboard");return <main className="mx-auto max-w-[1440px] space-y-6 pb-10"><header className="admin-page-header"><p className="admin-eyebrow">Founder Control Centre · Identity</p><h1 className="admin-page-title mt-3">Account Management</h1><p className="admin-page-description mt-3">Select individual or multiple staff and client accounts for protected deletion. Founder accounts are excluded and cannot be selected.</p></header><AccountManagementClient isFounder={Boolean(session.role.isFounderRole)} /></main>}
