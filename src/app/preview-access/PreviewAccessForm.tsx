"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export default function PreviewAccessForm({ nextPath }: { nextPath: string }) {
  const router = useRouter();
  const [accessKey, setAccessKey] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/prelaunch-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessKey }),
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Access could not be verified.");
        return;
      }
      router.replace(nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/admin");
      router.refresh();
    } catch {
      setError("The access service could not be reached. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-8 space-y-4">
      <label htmlFor="preview-access-key" className="block text-sm font-medium text-slate-200">Private access key</label>
      <input
        id="preview-access-key"
        type="password"
        value={accessKey}
        onChange={(event) => setAccessKey(event.target.value)}
        autoComplete="current-password"
        required
        minLength={24}
        className="min-h-12 w-full border border-white/15 bg-[#0b122b] px-4 text-sm text-white outline-none focus:border-cyan-300"
        placeholder="Enter your private access key"
      />
      {error && <p role="alert" className="text-sm leading-6 text-rose-300">{error}</p>}
      <button type="submit" disabled={loading || accessKey.length < 24} className="min-h-12 w-full bg-violet-600 px-5 text-sm font-semibold text-white hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50">
        {loading ? "Verifying access…" : "Unlock private preview"}
      </button>
    </form>
  );
}
