import { redirect } from "next/navigation";
import { headers, cookies } from "next/headers";
import { connectToDatabase } from "@/lib/db";
import Visitor from "@/models/Visitor";
import PageView from "@/models/PageView";
import { getServerSession } from "@/lib/auth/serverSession";
import { getAdminBasePath } from "@/lib/adminPath";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminTopBar from "@/components/admin/AdminTopBar";
import AdminSessionKeepAlive from "@/components/admin/AdminSessionKeepAlive";
import AIChatWidget from "@/components/shared/AIChatWidget";
import GlobalAITextRefiner from "@/components/admin/GlobalAITextRefiner";
import { migrateLegalPages } from "@/lib/migrateLegalPages";
import AnalyticsTracker from "@/components/public/AnalyticsTracker";

const internalVisitorChecks = new Map<string, Promise<void>>();

export default async function AdminShellLayout({children}:{children:React.ReactNode}) {
  const session=await getServerSession();
  const basePath=getAdminBasePath();
  // A client session must never authenticate the admin portal, even when the
  // same email address is also registered as a separate staff account.
  if (session?.user?.accountType === "client") redirect(basePath + "/login");
  if(session?.role?.isFounderRole){await connectToDatabase();await migrateLegalPages(session.user._id);}
  const visitorId=(await cookies()).get("tgo_visitor_id")?.value;
  if (session?.role?.isFounderRole && visitorId && /^[a-zA-Z0-9-]{12,80}$/.test(visitorId)) {
    let check = internalVisitorChecks.get(visitorId);
    if (!check) {
      check = (async () => {
        await connectToDatabase();
        const marked = await Visitor.updateOne(
          { visitorId, isInternal: { $ne: true } },
          { $set: { isInternal: true } },
        );
        if (marked.modifiedCount > 0) {
          await PageView.updateMany({ visitorId }, { $set: { isInternal: true } });
        }
      })().catch((error) => {
        internalVisitorChecks.delete(visitorId);
        throw error;
      });
      internalVisitorChecks.set(visitorId, check);
    }
    await check;
  }
  if(!session){
    const headersList=await headers();
    const currentPath=headersList.get("x-current-path")||"";
    const redirectParam=currentPath?"?redirect="+encodeURIComponent(currentPath):"";
    redirect(basePath+"/login"+redirectParam);
  }
  return <div className="tgo-admin-shell flex h-dvh overflow-hidden bg-[var(--bg-page)]">
    <AdminSessionKeepAlive />
    <AnalyticsTracker surface="admin" />
    <AdminSidebar userName={session.user.name} userEmail={session.user.email} roleName={session.role.name} basePath={basePath} isFounder={session.role.isFounderRole===true}/>
    <div id="admin-scroll-area" className="ml-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden px-4 pb-6 pt-0 sm:px-6 sm:pb-8 md:px-10 md:pb-8">
      <a href="#admin-main-content" className="tgo-admin-skip-link">Skip to main content</a>
      <AdminTopBar/>
      <div id="admin-main-content" className="tgo-admin-main-content min-w-0 scroll-mt-6" tabIndex={-1}>
        {children}
      </div>
    </div>
    {session?.role?.isFounderRole ? <GlobalAITextRefiner allowRememberPreference={true}/> : null}
    <AIChatWidget scope="admin" adminBasePath={basePath}/>
  </div>;
}
