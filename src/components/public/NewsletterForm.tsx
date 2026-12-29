"use client";

import { useCallback, useId, useState } from "react";
import Link from "next/link";
import TurnstileWidget from "@/components/public/TurnstileWidget";

export default function NewsletterForm() {
  const emailInputId = useId();
  const [email, setEmail] = useState("");
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [consent, setConsent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const handleTurnstileVerify = useCallback((token: string) => setTurnstileToken(token), []);
  const handleTurnstileExpire = useCallback(() => setTurnstileToken(""), []);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!consent) {
      setError("Please confirm that you would like to receive TGO DevStudio updates.");
      return;
    }
    if (!turnstileToken) {
      setError("Please complete the verification challenge.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, companyWebsite, turnstileToken, consent: true }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.message || "Failed to subscribe.");
        return;
      }

      setMessage(data.message || "Subscribed!");
      setEmail("");
      setConsent(false);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (message) {
    return <p className="text-sm text-brand-cyan-300" role="status">{message}</p>;
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <input
        type="text"
        value={companyWebsite}
        onChange={(e) => setCompanyWebsite(e.target.value)}
        className="hidden"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
      />
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor={emailInputId}>Email address</label>
        <input
          id={emailInputId}
          required
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
          className="w-full rounded-md border border-base-800 bg-base-900 px-3 py-2 text-sm text-neutral-100 outline-none focus:border-brand-cyan-400 sm:flex-1"
        />
        <button
          type="submit"
          disabled={isSubmitting || !consent}
          className="whitespace-nowrap rounded-md brand-gradient-bg px-4 py-2 text-sm font-semibold text-base-950 disabled:opacity-60"
        >
          {isSubmitting ? "Subscribing..." : "Subscribe"}
        </button>
      </div>
      <label className="flex items-start gap-2 text-xs leading-relaxed text-neutral-400">
        <input
          type="checkbox"
          checked={consent}
          onChange={(event) => setConsent(event.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-violet-500"
        />
        <span>I agree to receive TGO DevStudio company news, product and service updates, insights and announcements. I can unsubscribe at any time. Read our <Link href="/privacy" className="underline underline-offset-2 hover:text-brand-cyan-300">privacy notice</Link>.</span>
      </label>
      <TurnstileWidget onVerify={handleTurnstileVerify} onExpire={handleTurnstileExpire} onError={setError} hideError />
      {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
    </form>
  );
}
