"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

/**
 * Branded in-app launch transition for installed TGO PWAs.
 * The browser/OS owns the native splash screen; this screen takes over as soon
 * as the standalone document is ready, without changing browser-tab behaviour.
 */
export default function PWALaunchExperience() {
  const pathname = usePathname() || "/";
  const [visible, setVisible] = useState(true);
  const [standalone, setStandalone] = useState(false);

  const isClient = pathname === "/client" || pathname.startsWith("/client/");
  const isWorkforce = pathname === "/workforce" || pathname.startsWith("/workforce/");
  const isAdmin = ["/admin", "/control-panel", "/studio-admin", "/command-deck"].some((base) => pathname === base || pathname.startsWith(base + "/"));
  const app = isClient
    ? { name: "Client Portal", descriptor: "Your work. Clearly connected.", code: "CLIENT EXPERIENCE" }
    : isWorkforce
      ? { name: "Workforce", descriptor: "People and progress, in sync.", code: "WORKFORCE EXPERIENCE" }
      : isAdmin
        ? { name: "Administration", descriptor: "Clarity. Control. Continuity.", code: "FOUNDER EXPERIENCE" }
        : { name: "TGO DevStudio", descriptor: "Digital experiences, engineered with intent.", code: "DIGITAL ENGINEERING" };

  useEffect(() => {
    const isApp = window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setStandalone(isApp);
    if (!isApp) {
      setVisible(false);
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setVisible(false), reduced ? 450 : 1250);
    return () => window.clearTimeout(timer);
  }, []);

  if (!standalone || !visible) return null;

  return (
    <div className="tgo-pwa-launch" role="status" aria-live="polite" aria-label={`Opening TGO DevStudio ${app.name}`}>
      <div className="tgo-pwa-launch__frame">
        <div className="tgo-pwa-launch__topline">
          <span className="tgo-pwa-launch__index">TGO / 01</span>
          <span className="tgo-pwa-launch__code">{app.code}</span>
        </div>
        <div className="tgo-pwa-launch__identity">
          <div className="tgo-pwa-launch__mark">
            <img src="/icons/icon-512x512.png" alt="" width="76" height="76" />
          </div>
          <div className="tgo-pwa-launch__wordmark">
            <span className="tgo-pwa-launch__eyebrow">TGO</span>
            <span className="tgo-pwa-launch__name">{app.name}</span>
          </div>
        </div>
        <div className="tgo-pwa-launch__rule" />
        <div className="tgo-pwa-launch__bottom">
          <p className="tgo-pwa-launch__descriptor">{app.descriptor}</p>
          <div className="tgo-pwa-launch__loading">
            <span>PREPARING YOUR WORKSPACE</span>
            <span className="tgo-pwa-launch__track"><i /></span>
          </div>
        </div>
        <span className="tgo-pwa-launch__folio" aria-hidden="true">ENGINEERED WITH INTENT</span>
      </div>
    </div>
  );
}
