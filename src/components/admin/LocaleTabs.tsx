"use client";

import React from "react";
import { LOCALES, LANGUAGES, Locale } from "@/lib/i18n/config";

interface LocaleTabsProps {
  currentLocale: Locale;
  onLocaleChange: (locale: Locale) => void;
  translations?: Record<string, Record<string, unknown>>;
  translatableFields: string[];
}

export default function LocaleTabs({
  currentLocale,
  onLocaleChange,
  translations = {},
  translatableFields,
}: LocaleTabsProps) {
  const translatedCount = LOCALES.filter((locale) => {
    if (locale === "en") return false;
    const data = translations[locale];
    return Boolean(data && translatableFields.some((field) => {
      const value = data[field];
      return value !== undefined && value !== null && String(value).trim() !== "";
    }));
  }).length;

  return (
    <section className="tgo-locale-panel mb-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5" aria-label="Content language selection">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-sm font-semibold tracking-[-.01em] text-[var(--text-primary)]">Content language</h3>
            <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2 py-1 font-mono text-[9px] font-semibold tracking-[.08em] text-[var(--text-muted)]">{translatedCount} / {Math.max(0, LOCALES.length - 1)} TRANSLATED</span>
          </div>
          <p className="mt-1.5 text-xs leading-5 text-[var(--text-muted)]">
            {currentLocale === "en"
              ? "You are editing the canonical English source content."
              : `You are editing ${LANGUAGES[currentLocale].nativeName} (${LANGUAGES[currentLocale].name}). Empty fields use the English source as fallback.`}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Choose content language">
          {LOCALES.map((locale) => {
            const selected = currentLocale === locale;
            const info = LANGUAGES[locale];
            const isTranslated = locale === "en" || Boolean(translations[locale] && translatableFields.some((field) => {
              const value = translations[locale][field];
              return value !== undefined && value !== null && String(value).trim() !== "";
            }));
            return (
              <button
                key={locale}
                type="button"
                aria-pressed={selected}
                onClick={() => onLocaleChange(locale)}
                className={`inline-flex min-h-9 items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] ${selected ? "border-[var(--accent-primary)] bg-[var(--bg-surface-2)] text-[var(--text-primary)]" : "border-[var(--border-subtle)] bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-primary)]"}`}
              >
                <span>{info.nativeName}</span>
                {locale !== "en" && <span aria-label={isTranslated ? "Translation available" : "English fallback"} title={isTranslated ? "Translation available" : "Using English fallback"} className={`h-1.5 w-1.5 rounded-full ${isTranslated ? "bg-emerald-500" : "bg-amber-500"}`} />}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
