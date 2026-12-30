import Link from "next/link";
import { getAdminBasePath } from "@/lib/adminPath";
import AIWorkforceManager from "@/components/admin/AIWorkforceManager";
import AIAutomationScheduler from "@/components/admin/AIAutomationScheduler";
import AIObservabilityPanel from "@/components/admin/AIObservabilityPanel";
export default function AIWorkforcePage() {
  return <div className="space-y-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[.18em] text-cyan-400">AI workforce management</p><h1 className="font-display text-2xl font-semibold tracking-[-.035em] text-[var(--text-primary)] sm:text-3xl">Provider and agent operations</h1></div><Link href={getAdminBasePath()+"/ai-workforce/chatbots"} className="rounded-xl border border-cyan-400/30 px-4 py-2.5 text-sm font-semibold text-cyan-300 hover:bg-cyan-400/10">Configure public, client & admin assistants →</Link></div><div className="flex justify-end"><Link href={getAdminBasePath()+"/ai-workforce/memory-library"} className="rounded-xl border border-violet-400/30 px-4 py-2.5 text-sm font-semibold text-violet-300 hover:bg-violet-400/10">Manage AI memory files →</Link></div><AIWorkforceManager /><AIAutomationScheduler /><AIObservabilityPanel /></div>;
}
