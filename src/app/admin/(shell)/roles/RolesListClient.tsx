"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Crown, ShieldCheck } from "lucide-react";

interface RoleItem {
  _id: string;
  name: string;
  hierarchyLevel: number;
  isFounderRole: boolean;
}

export default function RolesListClient() {
  const pathname = usePathname();
  const basePathSegment = `/${pathname.split("/").filter(Boolean)[0]}`;
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setIsLoading(true);
      setError("");
      try {
        const response = await fetch("/api/roles", {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data.status !== "ok") {
          throw new Error(data.message || "Could not load roles and permissions.");
        }
        setRoles(Array.isArray(data.roles) ? data.roles : []);
      } catch (cause) {
        if (!controller.signal.aborted) {
          setError(cause instanceof Error ? cause.message : "Could not load roles and permissions.");
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }

    void load();
    return () => controller.abort();
  }, []);

  return (
    <section className="tgo-role-workspace space-y-4" aria-label="Role and permission directory">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[var(--text-muted)]">Access governance</p>
          <h2 className="mt-1 text-lg font-semibold text-[var(--text-primary)]">Role directory</h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">Authority levels and permission profiles assigned across the workspace.</p>
        </div>
        <span className="font-mono text-xs text-[var(--text-muted)]">{roles.length} {roles.length === 1 ? "role" : "roles"}</span>
      </div>

      {error && <p role="alert" className="rounded-lg border border-red-400/20 bg-red-400/[.06] p-3 text-sm text-red-300">{error}</p>}

      {isLoading ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-8 text-sm text-[var(--text-secondary)]" role="status">Loading role directory…</div>
      ) : roles.length === 0 && !error ? (
        <div className="rounded-xl border border-dashed border-[var(--border-subtle)] px-5 py-10 text-center">
          <ShieldCheck size={23} className="mx-auto text-[var(--text-muted)]" />
          <h3 className="mt-3 text-sm font-semibold text-[var(--text-primary)]">No roles configured</h3>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">Create a role to define controlled access for your team.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          {roles.map((role) => {
            const content = (
              <>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)]">
                  {role.isFounderRole ? <Crown size={17} /> : <ShieldCheck size={17} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-[var(--text-primary)]">{role.name}</span>
                  <span className="mt-1 block text-xs text-[var(--text-muted)]">
                    {role.isFounderRole ? "Protected founder authority · cannot be edited" : "Managed access profile"}
                  </span>
                </span>
                <span className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-1.5 font-mono text-[10px] font-semibold text-[var(--text-secondary)]">
                  LEVEL {role.hierarchyLevel}
                </span>
              </>
            );
            return role.isFounderRole ? (
              <div key={role._id} className="flex items-center gap-4 border-b border-[var(--border-subtle)] px-4 py-4 last:border-0 sm:px-5">{content}</div>
            ) : (
              <Link key={role._id} href={`${basePathSegment}/roles/${role._id}`} className="flex items-center gap-4 border-b border-[var(--border-subtle)] px-4 py-4 transition-colors last:border-0 hover:bg-[var(--bg-surface-2)] sm:px-5">{content}</Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
