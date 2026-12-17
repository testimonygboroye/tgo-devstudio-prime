import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth/serverSession";
import { getAdminBasePath } from "@/lib/adminPath";
export const dynamic = "force-dynamic";
export default async function AnalyticsArchivesPage() {
 const session=await getServerSession();
 if(!session) redirect(getAdminBasePath()+"/login");
 if(!session.role.isFounderRole&&!session.role.featurePermissions?.includes("founder.analytics.archive")) redirect(getAdminBasePath()+"/dashboard");
 return <main className="mx-auto max-w-[1440px] space-y-6 pb-10"><header className="admin-page-header"><p className="admin-eyebrow">Intelligence · Historical reporting</p><h1 className="admin-page-title mt-3">Analytics Archive</h1><p className="admin-page-description mt-3">Historical reporting periods with exact start, end and archive timestamps. Archived data is excluded from live analytics.</p><Link href={getAdminBasePath()+"/analytics"} className="mt-4 inline-flex rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-sm">← Live analytics</Link></header><section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"><p>Archive reports are available through the analytics archive API. The detailed report interface is being completed.</p></section></main>;
}
