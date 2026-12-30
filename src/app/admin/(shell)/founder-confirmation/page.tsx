import { Suspense } from "react";
import FounderConfirmationClient from "@/app/founder-confirmation/FounderConfirmationClient";
export const dynamic = "force-dynamic";
export default function FounderConfirmationAdminPage(){return <main className="mx-auto max-w-3xl space-y-6 pb-10"><header className="admin-page-header"><p className="admin-eyebrow">Founder Control Centre · Security</p><h1 className="admin-page-title mt-3">Sensitive operation confirmation</h1><p className="admin-page-description mt-3">Authenticate as Founder, review the request and confirm or reject the operation.</p></header><Suspense fallback={<p className="p-6">Loading secure confirmation…</p>}><FounderConfirmationClient /></Suspense></main>;}
