import { Suspense } from "react";
import FounderConfirmationClient from "./FounderConfirmationClient";
export const dynamic = "force-dynamic";
export default function FounderConfirmationPage(){return <Suspense fallback={<main className="p-8">Loading secure confirmation…</main>}><FounderConfirmationClient /></Suspense>;}
