"use client";

import { useCallback, useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: {
        sitekey: string;
        callback: (token: string) => void;
        "expired-callback"?: () => void;
        "error-callback"?: () => void;
        "timeout-callback"?: () => void;
        theme?: "light" | "dark" | "auto";
      }) => string;
      remove: (widgetId: string) => void;
      reset: (widgetId: string) => void;
    };
  }
}

interface TurnstileWidgetProps {
  onVerify: (token: string) => void;
  onExpire?: () => void;
  onError?: (message: string) => void;\n  hideError?: boolean;
}

const TURNSTILE_ENABLED = process.env.NEXT_PUBLIC_TURNSTILE_ENABLED !== "false";
const SCRIPT_ID = "tgo-cloudflare-turnstile-script";

export default function TurnstileWidget({ onVerify, onExpire, onError, hideError = false }: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [loadError, setLoadError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  const reportError = useCallback((message: string) => {
    setLoadError(message);
    onExpire?.();
    onError?.(message);
  }, [onError, onExpire]);

  useEffect(() => {
    let cancelled = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;

    const fail = (message: string) => {
      if (!cancelled) reportError(message);
    };

    async function initialise() {
      let enabled = TURNSTILE_ENABLED;
      try {
        const response = await fetch("/api/public-site-settings", { cache: "no-store" });
        if (response.ok) {
          const data = await response.json();
          if (data.settings?.turnstileEnabled === false) enabled = false;
        }
      } catch {
        // The server remains authoritative; do not silently bypass verification.
      }
      if (cancelled) return;
      if (!enabled) {
        setLoadError("");
        onVerify("turnstile-disabled");
        return;
      }

      const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
      if (!siteKey || !containerRef.current) {
        fail("Cloudflare verification is not configured correctly. Please contact the site administrator.");
        return;
      }

      const renderWidget = () => {
        if (cancelled || !window.turnstile || !containerRef.current || widgetIdRef.current) return;
        try {
          widgetIdRef.current = window.turnstile.render(containerRef.current, {
            sitekey: siteKey,
            theme: "auto",
            callback: (token) => { if (!cancelled) { setLoadError(""); onVerify(token); } },
            "expired-callback": () => { if (!cancelled) onExpire?.(); },
            "error-callback": () => fail("Cloudflare could not connect to its verification service. Check your internet connection and retry, or contact the site administrator."),
            "timeout-callback": () => fail("Cloudflare verification timed out. Please retry the challenge."),
          });
          if (timeout) clearTimeout(timeout);
        } catch {
          fail("Cloudflare verification could not be started. Please retry.");
        }
      };

      if (window.turnstile) {
        renderWidget();
        return;
      }

      let script = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement("script");
        script.id = SCRIPT_ID;
        script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      script.addEventListener("load", renderWidget, { once: true });
      script.addEventListener("error", () => fail("Cloudflare verification could not connect. Check that challenges.cloudflare.com is reachable on this network."), { once: true });
      timeout = setTimeout(() => {
        if (!window.turnstile) fail("Cloudflare verification is taking too long to load. Please retry.");
      }, 18000);
    }

    void initialise();
    return () => {
      cancelled = true;
      if (timeout) clearTimeout(timeout);
      if (window.turnstile && widgetIdRef.current) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [onVerify, onExpire, reportError, retryCount]);

  if (!TURNSTILE_ENABLED) return null;

  function retry() {
    setLoadError("");
    onError?.("");
    if (window.turnstile && widgetIdRef.current) {
      try { window.turnstile.reset(widgetIdRef.current); return; } catch { /* Recreate below. */ }
    }
    const oldScript = document.getElementById(SCRIPT_ID);
    if (oldScript && !window.turnstile) oldScript.remove();
    setRetryCount((value) => value + 1);
  }

  return (
    <div className="space-y-2">
      <div ref={containerRef} />
      {loadError && !hideError && <div role="alert" className="flex flex-wrap items-center gap-3 text-xs text-red-400">
        <span>{loadError}</span>
        <button type="button" onClick={retry} className="rounded-lg border border-white/15 px-3 py-1.5 font-semibold text-cyan-200 hover:bg-white/5">Retry verification</button>
      </div>}
    </div>
  );
}
