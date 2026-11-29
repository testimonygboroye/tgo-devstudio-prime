import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/serverSession";
import { connectToDatabase } from "@/lib/db";
import { runProviderCompletionWithFallback } from "@/lib/ai/provider-runtime";
import { AIMemory } from "@/models/AIKnowledge";
import { AIAgent } from "@/models/AIWorkforce";
import { writePlatformAuditEvent } from "@/lib/platform/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 50;

export async function POST(request: NextRequest) {
  const session = await getServerSession();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (session.user.accountType !== "staff" && !session.role?.isFounderRole) return NextResponse.json({ error: "Staff access required." }, { status: 403 });

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  const text = typeof body.text === "string" ? body.text.trim() : "";
  const context = typeof body.context === "string" ? body.context.slice(0, 300) : "general business communication";
  if (text.length < 3 || text.length > 12000) return NextResponse.json({ error: "Text must be between 3 and 12,000 characters." }, { status: 400 });

  await connectToDatabase();
  const learningTag = /support/i.test(context) ? "customer-support" : /enquiry|sales|proposal|client/i.test(context) ? "customer-success" : "";
  let memories;
  if (learningTag) {
    const roleFilter = learningTag === "customer-support"
      ? { enabled: true, operationalStatus: "ready" as const, $or: [{ role: /support|customer service/i }, { department: /support|customer service/i }, { jobTitle: /support|customer service/i }] }
      : { enabled: true, operationalStatus: "ready", $or: [{ role: /sales|customer success|business development|account executive/i }, { department: /sales|customer success/i }, { jobTitle: /sales|customer success|business development/i }] };
    const agent = await AIAgent.findOne(roleFilter as any).select("_id memoryKey memoryConfig").lean();
    const memoryKey = agent?.memoryConfig?.identityKey || agent?.memoryKey || String(agent?._id || "");
    memories = agent?.memoryConfig?.enabled ? await AIMemory.find({
      active: true,
      scope: "agent",
      agentId: agent._id,
      agentMemoryKey: memoryKey,
      tags: { $all: ["quality-reviewed", learningTag] },
      $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: new Date() } }],
    }).sort({ updatedAt: -1 }).limit(10).select("title content tags").lean() : [];
  } else {
    memories = await AIMemory.find({
      active: true,
      scope: "shared",
      tags: { $all: ["company-approved"] },
      $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: new Date() } }],
    }).sort({ updatedAt: -1 }).limit(10).select("title content tags").lean();
  }
  const memoryContext = memories.map((item) => item.title + ": " + item.content.slice(0, 1000)).join("\n").slice(0, 8000);
  const system = [
    "You are TGO DevStudio Prime's writing quality and refinement assistant.",
    "Improve the supplied text so it is grammatically correct, clear, professional, natural, well-structured and appropriate to its context.",
    "Preserve the original intent, factual claims, names, figures, links, commitments and language. Do not invent facts or add promises.",
    "Do not make the text unnecessarily longer. Improve detail only where clarity requires it.",
    "Return only the refined text, without commentary, headings, quotation marks or markdown fences.",
    memoryContext ? "Approved TGO writing principles:\n" + memoryContext : "",
  ].filter(Boolean).join("\n\n");
  try {
    const completion = await runProviderCompletionWithFallback("", "", system, JSON.stringify({ context, text }), "admin");
    const refinedText = completion.text.trim().slice(0, 12000);
    if (!refinedText) throw new Error("The AI provider returned an empty refinement.");
    await writePlatformAuditEvent({
      actorType: "human",
      actorId: String(session.user._id),
      actorLabel: session.user.name,
      action: "ai.text_refined",
      module: "ai-workforce",
      targetType: "text",
      outcome: "success",
      metadata: { context, inputCharacters: text.length, outputCharacters: refinedText.length, provider: completion.providerId || "", model: completion.model || "", inputTokens: completion.inputTokens, outputTokens: completion.outputTokens },
    });
    return NextResponse.json({ ok: true, refinedText, provider: completion.providerId || "", model: completion.model || "" });
  } catch (error) {
    return NextResponse.json({ error: (error instanceof Error ? error.message : "Text refinement failed.").slice(0, 500) }, { status: 502 });
  }
}
