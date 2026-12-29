import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/serverSession";
import { connectToDatabase } from "@/lib/db";
import { runProviderCompletionWithFallback } from "@/lib/ai/provider-runtime";
import { AIMemory } from "@/models/AIKnowledge";
import { AIAgent } from "@/models/AIWorkforce";
import { writePlatformAuditEvent } from "@/lib/platform/audit";
import { getApprovedWritingExamples, type LearningRoleTag } from "@/lib/ai/learning-examples";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 50;

export async function GET() {
  const session = await getServerSession();
  const isFounder = session?.role?.isFounderRole === true;
  return NextResponse.json({ available: isFounder, isClient: false });
}

export async function POST(request: NextRequest) {
  const session = await getServerSession();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (session.role?.isFounderRole !== true) return NextResponse.json({ error: "Founder access required." }, { status: 403 });
  const isClient = false;

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  const mode = body.mode === "draft" ? "draft" : "refine";
  const text = typeof body.text === "string" ? body.text.trim() : "";
  const context = typeof body.context === "strin¶»§q«^