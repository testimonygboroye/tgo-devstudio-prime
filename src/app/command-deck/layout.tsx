import type { ReactNode } from "react";
import AdminShellLayout from "@/app/admin/(shell)/layout";

/**
 * Direct-route fallback for the configured founder entry URL.
 * The proxy normally rewrites this URL to /admin/dashboard. If a host does
 * not execute the proxy (or its rewrite is unavailable), keep the entry
 * functional without bypassing the authenticated admin shell.
 */
export default function CommandDeckLayout({ children }: { children: ReactNode }) {
  return <AdminShellLayout>{children}</AdminShellLayout>;
}
