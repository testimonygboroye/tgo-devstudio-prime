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
        setError(data.message || "Faile¶»§q«^