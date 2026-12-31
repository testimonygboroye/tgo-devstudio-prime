"use client";

import { useEffect, useState } from "react";

type Props = { className?: string; width?: number; height?: number; alt?: string; priority?: boolean };
const FALLBACK_LOGO = "/logo.png";

/** Reads the same live logo setting used by the public header and footer. */
export default function GlobalBrandLogo({ className = "", width = 64, height = 64, alt = "TGO DevStudio logo", priority = false }: Props) {
  const [logoUrl, setLogoUrl] = useState(FALLBACK_LOGO);
  const [logoAlt, setLogoAlt] = useState(alt);

  useEffect(() => {
    let active = true;
    fetch("/api/public-site-settings", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return null;
        const payload = await response.json();
        return payload?.settings as { logoUrl?: string; logoAlt?: string } | undefined;
      })
      .then((settings) => {
        if (!active || !settings) return;
        const nextUrl = settings.logoUrl?.trim();
        if (nextUrl && (nextUrl.startsWith("/") && !nextUrl.startsWith("//") || /^https:\/\//i.test(nextUrl))) {
          setLogoUrl(nextUrl);
        }
        if (settings.logoAlt?.trim()) setLogoAlt(settings.logoAlt.trim());
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  return <img
    src={logoUrl}
    alt={logoAlt}
    width={width}
    height={height}
    className={className}
    loading={priority ? "eager" : "lazy"}
    fetchPriority={priority ? "high" : "auto"}
    onError={(event) => {
      if (event.currentTarget.src.endsWith(FALLBACK_LOGO)) return;
      setLogoUrl(FALLBACK_LOGO);
    }}
  />;
}
