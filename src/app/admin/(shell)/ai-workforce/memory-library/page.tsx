import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth/serverSession";
import { getAdminBasePath } from "@/lib/adminPath";
import AIMemoryFileLibrary from "@/components/admin/AIMemoryFileLibrary";
import AIAgentMemoryEditor from "@/components/admin/AIAgentMemoryEditor";
export const dynamic = "force-dynamic";
export default async function AIMemoryLibraryPage(){
 const session=await getServerSession();
 if(!session)redirect(getAdminBasePath()+"/login");
 if(!session.role.isFounderRole&&!session.role.featurePermissions?.some((p:string)=>["ai.workforce.manage","ai.memory.manage","founder.operations.manage"].includes(p)))redirect(getAdminBasePath()+"/dashboard");
 return <main className="mx-auto max-w-5xl space-y-4 pb-10"><header className="admin-page-header"><p className="admin-eyebrow">AI Workforce · Knowledge governance</p><h1 className="admin-page-title mt-3">AI knowledge governance</h1><p className="admin-page-description mt-2 max-w-3xl text-sm leading-6">Manage shared knowledge files and role-specific AI memory sources.</p></header><AIAgentMemoryEditor/><AIMemoryFileLibrary/></main>;
}
