import type { Metadata } from "next";
import Link from "next/link";
import PreviewAccessForm from "./PreviewAccessForm";

export const metadata: Metadata = {
  title: "Private Preview Access | TGO DevStudio",
  robots: { index: false, follow: false },
};

export default async function PreviewAccessPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const configured = Boolean(process.env.PRELAUNCH_ACCESS_KEY && process.env.PRELAUNCH_ACCESS_SECRET);
  let nextPath = "/admin";
  if (params.next?.startsWith("/")) {
    try {
      const candidate = new URL(params.next, "https://preview.invalid");
      if (candidate.origin === "https://preview.invalid") {
        nextPath = candidate.pathname + candidate.search + candidate.hash;
      }
    } catch {
      nextPath = "/admin";
    }
  }

  return (
    <main className="min-h-screen bg-[#080d20] px-5 py-16 text-white">
      <div className="mx-auto flex min-h-[70vh] max-w-xl flex-col justify-center">
        <div className="mb-8 text-xs tracking-[0.24em] text-cyan-300">TGO DEVSTUDIO · PRIVATE PREVIEW</div>
        <div className="border border-white/10 bg-white/[0.035] p-7 shadow-2xl sm:p-10">
          <p className="mb-3 text-xs tracking-[0.18em] text-violet-300">FOUNDER & AUTHORISED TESTING</p>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">The work continues<span className="text-violet-300">.</span></h1>
          <p className="mt-5 text-sm leading-7 text-slate-300">The public website is in prelaunch mode. Authorised team members can unlock the private preview to review the live platform and continue testing. Your normal administrator, client or workforce sign-in and permissions still apply.</p>
          {!configured ? (
            <div role="alert" className="mt-7 border border-amber-300/30 bg-amber-300/10 p-4 text-sm leading-6 text-amber-100">
              Private preview is not configured yet. The production environment needs both <code>PRELAUNCH_ACCESS_KEY</code> and <code>PRELAUNCH_ACCESS_SECRET</code>.
            </div>
          ) : <PreviewAccessForm nextPath={nextPath} />}
          <div className="mt-7 flex items-center justify-between border-t border-white/10 pt-5 text-xs text-slate-400">
            <Link href="/prelaunch" className="hover:text-white">Return to public prelaunch</Link>
            <span>Protected session · 12 hours</span>
          </div>
        </div>
        <p className="mt-6 text-center text-xs leading-6 text-slate-500">Private preview access does not bypass the platform’s existing authentication or role permissions.</p>
      </div>
    </main>
  );
}
