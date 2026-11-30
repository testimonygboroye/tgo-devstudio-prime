import Image from "next/image";

export default function CampaignLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#080d20] text-white">
      {children}
      <footer className="border-t border-white/10 bg-[#070b1a] px-5 py-8 sm:px-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-5 text-center sm:flex-row sm:text-left">
          <div className="flex items-center gap-3">
            <Image src="/logo.png" alt="TGO DevStudio" width={30} height={34} />
            <div><p className="text-xs font-semibold tracking-[0.2em]">TGO DEVSTUDIO</p><p className="mt-1 text-[10px] text-slate-400">Engineer what’s next.</p></div>
          </div>
          <p className="text-xs leading-6 text-slate-400">Headquartered in Nigeria · Serving a global audience</p>
          <p className="text-xs text-slate-500">© 2026–2027 TGO DevStudio. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
