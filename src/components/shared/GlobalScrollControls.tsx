"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowDown, ArrowUp } from "lucide-react";

const FALLBACK_PATHS = new Set([
  "/offline",
  "/offline.html",
  "/504",
  "/500",
  "/error",
]);

function isFallbackView(pathname: string) {
  return (
    FALLBACK_PATHS.has(pathname) ||
    pathname.startsWith("/_error") ||
    Boolean(
      document.querySelector(
        ".tgo-not-found, .tgo-offline, .tgo-error, .public-error-state, [data-tgo-fallback='true']",
      ),
    )
  );
}

/**
 * Site-wide scroll navigation. It is deliberately activity-driven: neither
 * button is visible until a real scroll event occurs, and both hide 2s after
 * the most recent scroll event.
 */
export default function GlobalScrollControls() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const activeScroller = useRef<HTMLElement | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let previousWindowY = window.scrollY;

    const hide = () => {
      setVisible(false);
      if (hideTimer.current) clearTimeout(hideTimer.current);
      hideTimer.current = null;
    };

    const handleScroll = (event: Event) => {
      if (isFallbackView(pathname)) {
        hide();
        return;
      }

      const target = event.target;
      if (target instanceof HTMLElement && target !== document.documentElement && target !== document.body) {
        if (target.scrollHeight > target.clientHeight + 1) {
          activeScroller.current = target;
        }
      } else {
        activeScroller.current = null;
      }

      const currentWindowY = window.scrollY;
      if (!activeScroller.current && currentWindowY === previousWindowY) return;
      previousWindowY = currentWindowY;

      setVisible(true);
      if (hideTimer.current) clearTimeout(hideTimer.current);
      hideTimer.current = setTimeout(() => setVisible(false), 2000);
    };

    const observer = new MutationObserver(() => {
      if (isFallbackView(pathname)) hide();
    });

    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "data-tgo-fallback"] });
    window.addEventListener("scroll", handleScroll, { passive: true, capture: true });

    return () => {
      window.removeEventListener("scroll", handleScroll, true);
      observer.disconnect();
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [pathname]);

  const scrollToEdge = (edge: "top" | "bottom") => {
    const scroller = activeScroller.current;
    if (scroller?.isConnected) {
      scroller.scrollTo({
        top: edge === "top" ? 0 : scroller.scrollHeight - scroller.clientHeight,
        behavior: "smooth",
      });
      return;
    }

    window.scrollTo({
      top: edge === "top" ? 0 : document.documentElement.scrollHeight - window.innerHeight,
      behavior: "smooth",
    });
  };

  if (!visible) return null;

  return (
    <div
      data-tgo-global-scroll-controls
      className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+1.5rem)] z-[90] flex justify-center"
      aria-label="Page scroll controls"
    >
      <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/10 bg-[#0A102A]/90 p-1.5 shadow-[0_12px_36px_rgba(0,0,0,.32)] backdrop-blur-xl">
        <button
          type="button"
          onClick={() => scrollToEdge("top")}
          aria-label="Back to top"
          title="Back to top"
          className="flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-cyan-200 transition hover:border-cyan-300/50 hover:bg-white/[0.12] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
        >
          <ArrowUp size={20} strokeWidth={2.2} />
        </button>
        <button
          type="button"
          onClick={() => scrollToEdge("bottom")}
          aria-label="Go to bottom"
          title="Go to bottom"
          className="flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-cyan-200 transition hover:border-cyan-300/50 hover:bg-white/[0.12] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
        >
          <ArrowDown size={20} strokeWidth={2.2} />
        </button>
      </div>
    </div>
  );
}
