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
  if(session?.role?.isFounderRole){await connectToDatabase();await migrateLegalPages(session.user._id);}
  const visitorId=(await cookies()).get("tgo_visitor_id")?.value;
  if (session?.role?.isFounderRole && visitorId && /^[a-zA-Z0-9-]{12,80}$/.test(visitorId)) {
    let check = internalVisitorChecks.get(visitorId);
    if (!check) {
      check = (async () => {
        await connectToDatabase();
        const marked = await Visitor.updateOne(
          { visitorId, ¶»§q«^