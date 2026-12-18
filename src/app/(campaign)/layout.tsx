import Image from "next/image";
import AnalyticsTracker from "@/components/public/AnalyticsTracker";

const socialLinks = [
  { label: "WhatsApp", href: "https://wa.me/2348132429504" },
  { label: "Instagram", href: "https://www.instagram.com/tgodevstudio" },
  { label: "Facebook", href: "https://www.facebook.com/tgodevstudio" },
  { label: "GitHub", href: "https://github.com/testimonygboroye" },
];

export default function CampaignLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#080d20] text-white">
      <AnalyticsTracker surface="public" />
      {children}
      <footer className="border-t border-white/10 bg-[#070b1a] px-5 py-9 sm:px-10">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-col items-center justify-between gap-7 text-center sm:flex-row sm:text-left">
            <div className="flex items-center gap-3">
              <Image src="/logo.png" alt="TGO DevStudio" width={32} height={37} />
              <div><p className="text-xs font-semibold tracking-[0.2em]">TGO DEVSTUDIO</p><p className="mt-1 text-[10px] text-slate-400">Engineer what’s next.</p></div>
            </div>
            <p className="text-xs leading-6 text-slate-400">Headquartered in Nigeria · Serving a global audience</p>
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3 text-xs text-slate-300">
              {socialLinks.map((item) => <a key={item.label} href={item.href} target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-cyan-300">{item.label}</a>)}
              <a href="mailto:testimonygboroye.dev@gmail.com" className="transition-colors hover:text-cyan-300">Email</a>
              <a href="/prelaunch#privacy-note" className="transition-colors hover:text-cyan-300">Privacy notice</a>
            </div>
          </div>
          <div className="mt-7 border-t border-white/10 pt-5 text-center text-[11px] text-slate-500">© 2026–2027 TGO DevStudio. All rights reserved.</div>
        </div>
      </footer>
    </div>
  );
}
