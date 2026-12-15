"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";

interface AdminSearchBarProps {
  placeholder?: string;
  defaultValue?: string;
  basePath: string;
}

export default function AdminSearchBar({ placeholder = "Search records…", defaultValue = "", basePath }: AdminSearchBarProps) {
  const router = useRouter();
  const [value, setValue] = useState(defaultValue);
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const timeout = window.setTimeout(() => {
      const query = value.trim();
      const params = new URLSearchParams();
      if (query) params.set("q", query);
      params.set("page", "1");
      router.replace(`${basePath}?${params.toString()}`, { scroll: false });
    }, 180);

    return () => window.clearTimeout(timeout);
  }, [value, basePath, router]);

  return (
    <div className="tgo-admin-search relative w-full max-w-md">
      <label htmlFor="admin-record-search" className="sr-only">Search records</label>
      <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
      <input
        id="admin-record-search"
        type="search"
        inputMode="search"
        autoComplete="off"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={placeholder}
        className="input-premium min-h-11 w-full rounded-lg pl-10 pr-10 text-sm"
      />
      {value && (
        <button type="button" onClick={() => setValue("")} aria-label="Clear search" className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]">
          <X size={14} />
        </button>
      )}
    </div>
  );
}
