import {redirect} from "next/navigation";
import {getServerSession} from "@/lib/auth/serverSession";
import {getAdminBasePath} from "@/lib/adminPath";
import {connectToDatabase} from "@/lib/db";
import WebsiteAccessControl from "@/models/WebsiteAccessControl";
import OperationRequestForm from "@/components/admin/OperationRequestForm";
import Link from "next/link";
export const dynamic="force-dynamic";
export default async function WebsiteAccessPage(){
 const session=await getServerSession();
 if(!session)redirect(getAdminBasePath()+"/login");
 if(!session.role.isFounderRole&&!session.role.featurePermissions?.includes("founder.website.access.manage")&&!session.role.featurePermissions?.includes("founder.website.access.schedule"))redirect(getAdminBasePath()+"/dashboard");
 await connectToDatabase();
 const control=await WebsiteAccessControl.findOne({key:"global"}).sort({updatedAt:-1}).lean();
 const mode=control?.mode||"legacy";
 const label=mode==="locked"?"Locked":mode==="unlocked"?"Unlocked":"Legacy environment-controlled gate";
 const tone=mode==="locked"?"border-amber-500/40 bg-amber-500/10 text-amber-300":mode==="unlocked"?"border-emerald-500/40 bg-emerald-500/10 text-emerald-300":"border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]";
 return <main className="mx-auto max-w-3xl space-y-6 pb-10"><header className="admin-page-header"><p className="admin-eyebrow">Founder Control Centre · Launch control</p><h1 className="admin-page-title mt-3">Website Access Control</h1><p className="admin-page-description mt-3">This is the single place to lock or unlock the live website. A lock request generates a fresh access key, requires the visible “I have saved the key” confirmation, emails the key to you and the Founder, then requires email confirmation and password re-entry. When the confirmed lock executes, it revokes existing device grants and locks the current browser and other devices across the shared site.</p></header><section className={`rounded-2xl border p-5 ${tone}`}><p className="text-xs font-semibold uppercase tracking-wider opacity-80">Current website access state</p><h2 className="mt-2 text-2xl font-bold">{label}</h2><p className="mt-2 text-sm opacity-90">{control?.changedAt? `Last changed ${new Date(control.changedAt).toLocaleString()}` : "No centralized access change has been recorded yet."}</p><p className="mt-2 text-xs opacity-80">All domains using the shared TGO DevStudio database read this same access state. A scheduled change takes effect when the protected operations runner processes it.</p></section><OperationRequestForm allowImmediate={session.role.isFounderRole || session.role.featurePermissions?.includes("founder.website.access.manage")} kind="site_lock" isFounder={session.role.isFounderRole} title="Lock website and revoke all authorized devices" description="Generate and securely save a fresh shared access key, then enter the Founder confirmation phrase. Email delivery is reported separately and does not block the lock."/><OperationRequestForm allowImmediate={session.role.isFounderRole || session.role.featurePermissions?.includes("founder.website.access.manage")} kind="site_unlock" isFounder={session.role.isFounderRole} title="Unlock website" description="Choose immediate execution or a scheduled time, then enter the Founder confirmation phrase. Public pages will open directly across configured domains."/><Link className="inline-flex rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)]" href={getAdminBasePath()+"/website-access/scheduled"}>View scheduled access operations →</Link></main>;
}
