"use client";

import { useEffect } from "react";

/**
 * Silently refreshes an already-authorized browser subscription on the
 * current deployment origin. This keeps Render and Vercel push endpoints
 * isolated when both deployments share the same database.
 */
export default function PushSubscriptionSync() {
  useEffect(() => {
    let cancelled = false;

    async function sync() {
      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window) ||
        Notification.permission !== "granted"
      ) return;

      const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (!subscription || cancelled) return;

      await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        keepalive: true,
        body: JSON.stringify({
          subscription: subscription.toJSON(),
          deviceLabel: /Android/i.test(navigator.userAgent) ? "Android device" : "Browser device",
        }),
      });
    }

    void sync().catch((error) => {
      console.warn("[Push] Existing subscription sync could not complete:", error);
    });

    return () => { cancelled = true; };
  }, []);

  return null;
}
