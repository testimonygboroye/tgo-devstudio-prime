"use client";

import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { usePathname } from "next/navigation";
import { ArrowDown, ArrowUp } from "lucide-react";

type Portal = "public" | "admin" | "client" | "workforce";
type PortalDurations = { topDurationMs: number; bottomDurationMs: number };

const DEFAULT_DURATIONS: PortalDurations = { topDurationMs: 700, bottomDurationMs: 700 };
const SETTINGS_CACHE_TTL_MS = 60_000;
const settingsCache = new Map<Portal, { value: PortalDurations; expiresAt: number }>();
const settingsRequests = new Map<Portal, Promise<PortalDurations>>();

function loadPortalSettings(portal: Portal): Promise<PortalDurations> {
  const cached = settingsCache.get(portal);
  if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.value);

  const pending = settingsRequests.get(portal);
  if (pending) return pending;

  const request = fetch("/api/platform/experience-settings", { cache: "no-store" })
    .then((response) => {
      if (!response.ok) throw new Error("Settings unavailable");
      return response.json();
    })
    .then((result) => {
      const saved = result.scrollNavigation?.[portal];
      const value = {
        topDurationMs: Math.min(5000, Math.max(150, Number(saved?.topDurationMs) || DEFAULT_DURATIONS.topDurationMs)),
        bottomDurationMs: Math.min(5000, Math.max(150, Number(saved?.bottomDurationMs) || DEFAULT_DURATIONS.bottomDurationMs)),
      };
      settingsCache.set(portal, { value, expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS });
      return value;
    })
    .finally(() => settingsRequests.delete(portal));

  settingsRequests.set(portal, request);
  return request;
}
const FALLBACK_PATHS = new Set([
  "/offline", "/offline.html", "/404", "/404.html", "/not-found",
  "/500", "/500.html", "/502", "/502.html", "/503", "/503.html",
  "/504", "/504.html", "/error", "/maintenance", "/gateway-timeout",
  "/service-unavailable", "/service-unavailable.html",
]);

function isFallbackView(pathname: string) {
  return (
    FALLBACK_PATHS.has(pathname) ||
    (pathname.startsWith("/_error") || pathname.startsWith("/_not-found")) ||
    Boolean(
      document.querySelector(
        ".tgo-not-found, .tgo-offline, .tgo-error, [data-tgo-fallback='true']",
      ),
    )
  );
}

function portalForPath(pathname: string): Portal {
  if (pathname === "/client" || pathname.startsWith("/client/")) return "client";
  if (pathname === "/workforce" || pathname.startsWith("/workforce/")) return "workforce";
  if (
    ["/admin", "/control-panel", "/studio-admin", "/command-deck"].some(
      (prefix) => pathname === prefix || pathname.startsWith(prefix + "/"),
    )
  ) return "admin";
  return "public";
}

function animateScroll(
  scroller: HTMLElement | null,
  edge: "top" | "bottom",
  durationMs: number,
  frameRef: MutableRefObject<number | null>,
) {
  if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);

  const element = scroller?.isConnected ? scroller : null;
  const start = element ? element.scrollTop : window.scrollY;
  const max = element
    ? Math.max(0, element.scrollHeight - element.clientHeight)
    : Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  const destination = edge === "top" ? 0 : max;
  const distance = destination - start;

  if (Math.abs(distance) < 1) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    if (element) element.scrollTop = destination;
    else window.scrollTo({ top: destination, behavior: "auto" });
    return;
  }

  const startedAt = performance.now();
  const tick = (now: number) => {
    const progress = Math.min(1, (now - startedAt) / durationMs);
    const eased = progress < 0.5
      ? 4 * progress * progress * progress
      : 1 - Math.pow(-2 * progress + 2, 3) / 2;
    const position = start + distance * eased;

    if (element) element.scrollTop = position;
    else window.scrollTo({ top: position, behavior: "auto" });

    if (progress < 1) frameRef.current = requestAnimationFrame(tick);
    else frameRef.current = null;
  };

  frameRef.current = requestAnimationFrame(tick);
}

/**
 * Shared scroll controls for all four TGO portals. Both controls are only
 * rendered after genuine scroll activity and hide after two idle seconds.
 */
export default function GlobalScrollControls() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [durations, setDurations] = useState<PortalDurations>(DEFAULT_DURATIONS);
  const activeScroller = useRef<HTMLElement | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const animationFrame = useRef<number | null>(null);
  const userScrollIntent = useRef(false);
  const intentTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    if (isFallbackView(pathname)) {
      setVisible(false);
      return () => { active = false; };
    }
    const portal = portalForPath(pathname);

    loadPortalSettings(portal)
      .then((value) => {
        if (active) setDurations(value);
      })
      .catch(() => {
        if (active) setDurations(DEFAULT_DURATIONS);
      });

    return () => {
      active = false;
    };
  }, [pathname]);

  useEffect(() => {
    const onSettingsUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ portal: Portal; settings: PortalDurations }>).detail;
      if (!detail || detail.portal !== portalForPath(pathname)) return;
      settingsCache.set(detail.portal, { value: detail.settings, expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS });
      setDurations(detail.settings);
    };
    window.addEventListener("tgo:scroll-settings-updated", onSettingsUpdated);
    return () => window.removeEventListener("tgo:scroll-settings-updated", onSettingsUpdated);
  }, [pathname]);

  useEffect(() => {
    activeScroller.current = null;
    window.requestAnimationFrame(() => setVisible(false));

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

      // The admin shell owns its own page scroller. Other portals use the
      // document viewport. Never bind the controls to a nested table/sidebar
      // scroller: the arrows must always navigate the whole page.
      const adminScroller = portalForPath(pathname) === "admin"
        ? document.getElementById("admin-scroll-area")
        : null;
      activeScroller.current = adminScroller && adminScroller.scrollHeight > adminScroller.clientHeight + 1
        ? adminScroller
        : null;

      setVisible(true);
      if (hideTimer.current) clearTimeout(hideTimer.current);
      hideTimer.current = setTimeout(() => setVisible(false), 2000);
    };

    const cancelAnimation = () => {
      if (animationFrame.current !== null) {
        cancelAnimationFrame(animationFrame.current);
        animationFrame.current = null;
      }
    };
    const markScrollIntent = () => {
      userScrollIntent.current = true;
      if (intentTimer.current) clearTimeout(intentTimer.current);
      intentTimer.current = setTimeout(() => { userScrollIntent.current = false; }, 500);
    };
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) > 0 || Math.abs(event.deltaX) > 0) markScrollIntent();
      cancelAnimation();
    };
    const onTouchMove = () => { markScrollIntent(); cancelAnimation(); };
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && event.button === 0) markScrollIntent();
      cancelAnimation();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(event.key)) markScrollIntent();
      cancelAnimation();
    };
    window.addEventListener("scroll", handleScroll, { passive: true, capture: true });
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("touchstart", cancelAnimation, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", cancelAnimation);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
      if (hideTimer.current) clearTimeout(hideTimer.current);
      if (intentTimer.current) clearTimeout(intentTimer.current);
      if (animationFrame.current !== null) cancelAnimationFrame(animationFrame.current);
    };
  }, [pathname]);

  const scrollToEdge = (edge: "top" | "bottom") => {
    animateScroll(
      activeScroller.current,
      edge,
      edge === "top" ? durations.topDurationMs : durations.bottomDurationMs,
      animationFrame,
    );
  };

  if (!visible) return null;

  return (
    <div
      data-tgo-global-scroll-controls
      className="tgo-global-scroll-controls pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+1.5rem)] z-[90] flex justify-center"
      aria-label="Page scroll controls"
    >
      <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/15 bg-[#10182a] p-1.5">
        <button
          type="button"
          onClick={() => scrollToEdge("top")}
          aria-label="Back to top"
          title="Back to top"
          className="flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-white/[0.045] text-[#c5baf5] transition-colors duration-100 hover:border-[#8f7ce0]/45 hover:bg-white/[0.08] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9b8aff]"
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
