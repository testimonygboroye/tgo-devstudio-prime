"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export default function PublicNavigationScrollReset() {
  const pathname = usePathname();
  useEffect(() => {
    if (!pathname || pathname.startsWith("/admin") || pathname.startsWith("/client") || pathname.startsWith("/workforce")) return;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname]);
  return null;
}
