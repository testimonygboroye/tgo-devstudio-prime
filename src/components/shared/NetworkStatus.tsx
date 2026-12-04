"use client";
import { useCallback, useEffect, useRef, useState } from "react";

type ConnectionState = "online" | "offline" | "restored";
let offlineRequestGuardInstalled = false;
let pendingUserActionUntil = 0;
const guardedXhrs = new WeakSet<XMLHttpRequest>();
const markNetworkAction = () => { pendingUserActionUntil = Date.now() + 4500; };
const consumeNetworkAction = () => {
  if (Date.now() > pendingUserActionUntil) return false;
  pendingUserActionUntil = 0;
  return true;
};

function goToOfflinePage() {
  if (location.pathname === "/offline.html") return;
  const requested = location.pathname + location.search + location.hash;
  location.assign("/offline.html?requested=" + encodeURIComponent(requested));
}

function installOfflineRequestGuard() {
  if (offlineRequestGuardInstalled || typeof window === "undefined") return;
  offlineRequestGuardInstalled = true;

  // Only real navigation/action controls count. Scrolling, tapping page content,
  // background polling and unrelated refreshes must never eject an open page.
  document.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest('a[href],button,[role="button"],input[type="submit"],input[type="button"]')) {
      markNetworkAction();
    }
  }, true);

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const target = event.target;
    if (target instanceof Element && target.closest('a[href],button,[role="button"],input[type="submit"]')) {
      markNetworkAction();
    }
  }, true);

  const originalFetch = window.fetch.bind(window);
  window.fetch = ((...args: Parameters<typeof fetch>) => originalFetch(...args).catch((error) => {
    if (!navigator.onLine && consumeNetworkAction()) goToOfflinePage();
    throw error;
  })) as typeof window.fetch;

  const originalSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (...args: Parameters<XMLHttpRequest["send"]>) {
    if (!guardedXhrs.has(this)) {
      guardedXhrs.add(this);
      const handleFailure = () => {
        if (!navigator.onLine && consumeNetworkAction()) goToOfflinePage();
      };
      this.addEventListener("error", handleFailure, { once: true });
      this.addEventListener("timeout", handleFailure, { once: true });
    }
    return originalSend.apply(this, args);
  };

  document.addEventListener("submit", (event) => {
    if (!navigator.onLine && event.target instanceof HTMLFormElement) {
      event.preventDefault();
      markNetworkAction();
      goToOfflinePage();
    }
  }, true);
}

export default function NetworkStatus() {
  const [state, setState] = useState<ConnectionState>("online");
  const [visible, setVisible] = useState(false);
  const verifyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wasOffline = useRef(false);
  const dismissedDuringOutage = useRef(false);

  const clearTimers = useCallback(() => {
    if (verifyTimer.current) clearTimeout(verifyTimer.current);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    verifyTimer.current = null;
    hideTimer.current = null;
  }, []);

  const confirmConnection = useCallback(async () => {
    if (!navigator.onLine) return;
    try {
      const response = await fetch(`/favicon.png?network-check=${Date.now()}`, {
        method: "HEAD", cache: "no-store", credentials: "same-origin",
      });
      if (!response.ok) throw new Error("Connection check failed");
      clearTimers();
      if (!wasOffline.current) return;
      wasOffline.current = false;
      dismissedDuringOutage.current = false;
      setState("restored");
      setVisible(true);
      hideTimer.current = setTimeout(() => {
        setVisible(false);
        setState("online");
      }, 2200);
    } catch {
      // A browser "online" event is not proof that the site is reachable.
    }
  }, [clearTimers]);

  useEffect(() => {
    installOfflineRequestGuard();
    if (!navigator.onLine) {
      wasOffline.current = true;
      setState("offline");
      setVisible(true);
    }

    const handleOffline = () => {
      clearTimers();
      wasOffline.current = true;
      setState("offline");
      if (!dismissedDuringOutage.current) setVisible(true);
    };
    const handleOnline = () => {
      if (!wasOffline.current) return;
      if (verifyTimer.current) clearTimeout(verifyTimer.current);
      verifyTimer.current = setTimeout(() => void confirmConnection(), 300);
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible" && navigator.onLine && wasOffline.current) {
        void confirmConnection();
      }
    };
    const interval = window.setInterval(() => {
      if (!navigator.onLine && !wasOffline.current) handleOffline();
      else if (navigator.onLine && wasOffline.current) void confirmConnection();
    }, 12000);

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      clearTimers();
      window.clearInterval(interval);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [clearTimers, confirmConnection]);

  const retry = () => { if (navigator.onLine) void confirmConnection(); };
  const dismiss = () => {
    setVisible(false);
    if (state === "offline") dismissedDuringOutage.current = true;
  };

  if (!visible || state === "online") return null;
  const restored = state === "restored";
  return (
    <div className={`tgo-network-toast ${restored ? "is-restored" : "is-offline"}`} role="status" aria-live="polite" aria-atomic="true">
      <span className="tgo-network-icon" aria-hidden="true">{restored ? "✓" : "⌁"}</span>
      <span className="tgo-network-copy">
        <strong>{restored ? "Connection restored" : "You're offline"}</strong>
        <span>{restored ? "You're back online. Everything is ready." : "Some features may be unavailable until you reconnect."}</span>
      </span>
      {!restored && <button type="button" className="tgo-network-retry" onClick={retry} disabled={!navigator.onLine}>Retry</button>}
      <button type="button" className="tgo-network-close" onClick={dismiss} aria-label="Dismiss connection notice">×</button>
    </div>
  );
}
