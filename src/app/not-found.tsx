import Link from "next/link";
import { ArrowLeft, Home } from "lucide-react";
import { getPublicSiteSettings } from "@/lib/publicSite/getPublicSiteSettings";
import { PUBLIC_SITE_SETTINGS_DEFAULTS } from "@/lib/constants/publicSiteDefaults";

export const dynamic = "force-dynamic";

export default async function NotFound() {
  const settings = await getPublicSiteSettings().catch(() => null);
  const copy = settings || PUBLIC_SITE_SETTINGS_DEFAULTS;
  return (
    <main data-tgo-fallback="true" className="tgo-not-found min-h-[100svh] w-full overflow-hidden px-5 py-12 sm:px-8">
      <div className="mx-auto flex min-h-[calc(100svh-6rem)] w-full max-w-3xl flex-col items-center justify-center text-center">
        <div className="relative mb-9 flex h-36 w-36 items-center justify-center rounded-full border border-violet-400/30 bg-violet-500/[.06] sm:h-44 sm:w-44">
          <div className="absolute inset-3 rounded-full border border-dashed border-cyan-300/25" />
          <span className="text-6xl font-extrabold tracking-tight text-violet-400 sm:text-7xl">404</span>
          <span className="absolute right-1 top-5 h-2.5 w-2.5 rounded-full bg-cyan-300 shadow-[0_0_18px_rgba(46,197,240,.55)]" />
        </div>
        <p className="eyebrow-label mb-5">{copy.notFoundEyebrow || "A LITTLE OFF COURSE"}</p>
        <h1 className="max-w-2xl text-4xl font-bold leading-[1.04] tracking-tight text-[var(--text-primary)] sm:text-6xl">
          {copy.notFoundHeadline || "This page"}<br /><span className="text-violet-400">{copy.notFoundAccent || "isn't here."}</span>
        </h1>
        <p className="mt-7 max-w-xl text-base leading-8 text-[var(--text-secondary)] sm:text-lg">
          {copy.notFoundDescription || "The address may have changed, the page may have moved, or the link may have taken a wrong turn. Let’s get you somewhere useful."}
        </p>
        <div className="mt-9 flex w-full max-w-md flex-col justify-center gap-3 sm:flex-row">
          <Link href={copy.notFoundPrimaryHref || "/"} className="btn-premium-primary inline-flex items-center justify-center gap-2 rounded-full px-7 py-3.5 font-semibold text-white"><Home size={17}/>{copy.notFoundPrimaryLabel || "Back to home"}</Link>
          <Link href={copy.notFoundSecondaryHref || "/"} className="btn-premium-secondary inline-flex items-center justify-center gap-2 rounded-full px-7 py-3.5 font-semibold text-[var(--text-primary)]">{copy.notFoundSecondaryLabel || "Go back"}<ArrowLeft size={16}/></Link>
        </div>
      </div>
    </main>
  );
}
