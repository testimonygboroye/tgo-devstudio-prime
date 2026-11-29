import { redirect } from "next/navigation";
import { headers, cookies } from "next/headers";
import { connectToDatabase } from "@/lib/db";
import Visitor from "@/models/Visitor";
import PageView from "@/models/PageView";
import { getServerSession } from "@/lib/auth/serverSession";
import { getAdminBasePath } from "@/lib/adminPath";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminTopBar from "@/components/admin/AdminTopBar";
import BackToTopButton from "@/components/shared/BackToTopButton";
import AIChatWidget from "@/components/shared/AIChatWidget";
import GlobalAITextRefiner from "@/components/admin/GlobalAITextRefiner";
import { migrateLegalPages } from "@/lib/migrateLegalPages";

export default async function AdminShellLayout({children}:{children:React.ReactNode}) {
  const session=await getServerSession();
  const basePath=getAdminBasePath();
  if(session?.role?.isFounderRole){await connectToDatabase();await migrateLegalPages(session.user._id);}
  const visitorId=(await cookies()).get("tgo_visitor_id")?.value;
  if(session?.role?.isFounderRole&&visitorId&&/^[a-zA-Z0-9-]{12,80}$/.test(visitorId)){
    await connectToDatabase();
    const marked=await Visitor.updateOne({visitorId,isInternal:{$ne:true}},{$set:{isInternal:true}});
    if(marked.modifiedCount>0)await PageView.updateMany({visitorId},{$set:{isInternal:true}});
  }
  if(!session){
    const headersList=await headers();
    const currentPath=headersList.get("x-current-path")||"";
    const redirectParam=currentPath?"?redirect="+encodeURIComponent(currentPath):"";
    redirect(basePath+"/login"+redirectParam);
  }
  return <div className="flex h-dvh overflow-hidden bg-[var(--bg-page)]">
    <AdminSidebar userName={session.user.name} userEmail={session.user.email} roleName={session.role.name} basePath={basePath} isFounder={session.role.isFounderRole===true}/>
    <div id="admin-scroll-area" className="ml-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden px-4 py-6 sm:px-6 md:px-10 md:py-8">
      <AdminTopBar/>
      {children}
      <BackToTopButton scrollContainerId="admin-scroll-area" position="right"/>
    </div>
    <AIChatWidget scope="admin" adminBasePath={basePath}/>
    <GlobalAITextRefiner/>
  </div>;
}
