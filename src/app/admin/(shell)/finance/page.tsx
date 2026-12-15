import {redirect} from "next/navigation";
import {getServerSession} from "@/lib/auth/serverSession";
import {getAdminBasePath} from "@/lib/adminPath";
import FinanceOperationsManager from "@/components/admin/platform/FinanceOperationsManager";
export const dynamic="force-dynamic";
export const metadata={title:"Finance & Payments | TGO Admin"};
export default async function FinancePage(){
 const session=await getServerSession();
 if(!session)redirect(`${getAdminBasePath()}/login`);
 if(!session.role?.isFounderRole)redirect(`${getAdminBasePath()}/dashboard`);
 return <main className="mx-auto max-w-[1440px] space-y-6 pb-10"><header className="admin-page-header"><p className="admin-eyebrow">Business operations · Finance</p><h1 className="admin-page-title mt-3">Finance &amp; payments</h1><p className="admin-page-description mt-3">Configure payment methods, issue invoices, reconcile verified payments, manage client credits, review expenses and refunds, and inspect the financial ledger.</p></header><FinanceOperationsManager/></main>;
}
