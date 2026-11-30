"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, LockKeyhole, Sparkles } from "lucide-react";

const REDIRECT_SECONDS = 6;

export default function PageLockedPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [seconds, setSeconds] = useState(REDIRECT_SECONDS);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSeconds((current) => {
        if (current <= 1) {
          window.clearInterval(timer);
          router.replace("/prelaunch");
          return 0;
        }
        return current - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [router]);

  const progress = ((REDIRECT_SECONDS - seconds) / REDIRECT_SECONDS) * 100;
  const next = searchParams.get("next");
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#080d20] px-5 py-12 text-white">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_12%,rgba(91,46,232,0.22),transparent_52%)]" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.05)_1px,transparent_1px)] [background-size:54px_54px]" />

      <section className="relative w-full max-w-2xl">
        <div className="mb-8 flex items-center justify-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center border border-violet-300/30 bg-violet-400/10 text-violet-200">
            <LockKeyhole size={20} strokeWidth={1.6} />
          </div>
          <div className="text-left">
            <p className="text-xs font-semibold tracking-[0.23em] text-white">TGO DEVSTUDIO</p>
            <p className="mt-1 text-[10px] tracking-[0.18em] text-slate-400">A NEW DIGITAL CHAPTER IS APPROACHING</p>
          </div>
        </div>

        <div className="border border-white/10 bg-[#0d1430]/90 px-6 py-9 shadow-[0_30px_100px_rgba(0,0,0,0.38)] sm:px-12 sm:py-12">
          <div className="mb-6 flex items-center gap-2 text-[10px] font-medium tracking-[0.2em] text-cyan-300">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-300" />
            TEMPORARILY UNAVAILABLE · PRELAUNCH
          </div>

          <div className="mb-6 flex h-14 w-14 items-center justify-center border border-violet-300/25 bg-violet-400/[0.08] text-violet-200">
            <Sparkles size={25} strokeWidth={1.5} />
          </div>

          <h1 className="max-w-xl text-3xl font-semibold leading-[1.12] tracking-[-0.045em] sm:text-5xl">
            This page is ready for its moment.
          </h1>
          <p className="mt-6 text-base leading-8 text-slate-300 sm:text-lg">
            The page you’re looking for is part of the TGO DevStudio digital experience. We’re preparing the platform for its official public opening, so this destination is temporarily locked during our prelaunch period.
          </p>
          <p className="mt-4 text-sm leading-7 text-slate-400">
            It will become available when TGO DevStudio officially launches on <strong className="font-semibold text-white">1 January 2027</strong>. Thank you for your patience and for being here ahead of launch. In the meantime, we’d love to welcome you to our prelaunch page and show you what we’re building.
          </p>

          <div className="mt-9 border-t border-white/10 pt-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-[10px] font-semibold tracking-[0.18em] text-cyan-300">UP NEXT</p>
                <p className="mt-2 text-sm font-medium text-white">You’ll be redirected to the prelaunch page in</p>
              </div>
              <div className="flex items-baseline gap-2" aria-live="polite" aria-atomic="true">
                <span className="min-w-[2ch] text-4xl font-semibold tabular-nums tracking-tight text-white">{seconds}</span>
                <span className="text-xs tracking-[0.18em] text-slate-400">SECONDS</span>
              </div>
            </div>
            <div
              className="mt-4 h-1 overflow-hidden bg-white/10"
              role="progressbar"
              aria-label="Time remaining before redirect"
              aria-valuemin={0}
              aria-valuemax={REDIRECT_SECONDS}
              aria-valuenow={REDIRECT_SECONDS - seconds}
            >
              <div className="h-full bg-gradient-to-r from-violet-500 to-cyan-300 transition-[width] duration-1000 ease-linear" style={{ width: progress + "%" }} />
            </div>
            <p className="mt-3 text-xs leading-6 text-slate-500">You don’t need to do anything. We’ll take you there automatically.</p>
          </div>

          <Link
            href="/prelaunch"
            className="mt-7 inline-flex min-h-12 w-full items-center justify-center gap-3 bg-violet-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-violet-500"
          >
            Visit the prelaunch page now <ArrowRight size={16} />
          </Link>
        </div>

        <p className="mt-6 text-center text-[10px] tracking-[0.12em] text-slate-500">TGO DEVSTUDIO · ENGINEER WHAT’S NEXT.</p>
      </section>
    </main>
  );
}
