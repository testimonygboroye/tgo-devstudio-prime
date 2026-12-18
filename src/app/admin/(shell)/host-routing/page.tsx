import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth/serverSession";
import { getAdminBasePath } from "@/lib/adminPath";
import HostRoutingManager from "@/components/admin/HostRoutingManager";
export const dynamic = "force-dynamic";
export default async function HostRoutingPage() {
  const session = await getServerSession();
  if (!session) redirect(getAdminBasePath() + "/login");
  if (!session.role.isFounderRole && !session.role.featurePermissions?.includes("founder.website.access.manage")) redirect(getAdminBasePath() + "/dashboard");
  return <main className="mx-auto max-w-3xl space-y-6 pb-10"><header className="admin-page-header"><p className="admin-eyebrow">Founder Control Centre · Domains</p><h1 className="admin-page-title mt-3">Domain Routing</h1><p className="admin-page-description mt-3">Choose one direction for production traffic across Vercel (primary), Render (secondary) and Netlify (tertiary). Routing is disabled by default. Only one direction can be active at a time.</p></header><HostRoutingManager /></main>;
}
