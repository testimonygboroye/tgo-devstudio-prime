"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const EXEMPT_PATHS = [
  "/page-locked",
  "/preview-access",
  "/prelaunch",
  "/founder-confirmation",
];

function isExempt(pathname: string) {
  return EXEMPT_PATHS.some((path) => pathname === path || pathname.startsWith(path + "/"));
}

export default function SiteAccessGuard() {
  const pathname = usePathname();

  useEffect(() => {
    if (isExempt(pathname)) return;

    let active = true;
    let redirecting = false;

    const checkAccess = async () => {
      if (!active || redirecting || document.visibilityState === "prerender") return;
      try {
        const response = await fetch("/api/site-access-status", {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "Cache-Control": "no-cache" },
        });
        if (!response.ok) return;
        const status = await response.json() as { locked?: boolean; authorized?: boolean };
        if (active && status.locked && !status.authorized) {
          redirecting = true;
          const next = window.location.pathname + window.location.search;
          window.location.replace("/page-locked?next=" + encodeURIComponent(next));
        }
      } catch {
        // A transient network failure must not log out a valid device.
      }
    };

    void checkAccess();
    const timer = window.setInterval(() => void checkAccess(), 3000);
    const onFocus = () => void checkAccess();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);

    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [pathname]);

  return null;
}
