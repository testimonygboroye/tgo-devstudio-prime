"use client";

import { useEffect } from "react";

/**
 * Refreshes the admin access token while the workspace is open. Network
 * interruptions are not treated as logout events; later attempts can recover.
 */
export default function AdminSessionKeepAlive() {
  useEffect(() => {
    let disposed = false;
    let refreshInFlight: Promise<void> | null = null;

    const refresh = () => {
      if (disposed || document.visibilityState !== "visible") return;
      if (refreshInFlight) return refreshInFlight;

      refreshInFlight = (async () => {
        for (let attempt = 0; attempt < 3 && !disposed; attempt += 1) {
          const controller = new AbortController();
          const timeout = window.setTimeout(() => controller.abort(), 12_000);
          try {
            const response = await fetch("/api/auth/refresh", {
              method: "POST",
              credentials: "same-origin",
              cache: "no-store",
              headers: { "x-tgo-session-refresh": "1" },
              signal: controller.signal,
            });
            if (response.ok || response.status === 401 || response.status === 403) {
              // Invalid/revoked refresh credentials are not silently replaced.
              // In particular, never clear cookies or force a logout here.
              return;
            }
          } catch {
            // A temporary offline/timeout condition is not a logout event.
          } finally {
            window.clearTimeout(timeout);
          }

          if (attempt < 2) {
            await new Promise((resolve) => window.setTimeout(resolve, 1_000 * (attempt + 1)));
          }
        }
      })().finally(() => {
        refreshInFlight = null;
      });

      return refreshInFlight;
    };

    const interval = window.setInterval(() => void refresh(), 8 * 60 * 1000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const onOnline = () => void refresh();

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    window.addEventListener("online", onOnline);

    return () => {
      disposed = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  return null;
}
