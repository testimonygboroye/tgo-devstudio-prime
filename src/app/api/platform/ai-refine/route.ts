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
  const context = typeof body.context === "string" ? body.context.slice(0, 300) : "general business communication";
  const refinementPrompt = typeof body.refinementPrompt === "string" ? body.refinementPrompt.trim().slice(0, 1500) : "";
  const rememberPreference = !isClient && body.rememberPreference === true;
  if (text.length < 3 || text.length > 100000) return NextResponse.json({ error: "Text must be between 3 and 100,000 characters." }, { status: 400 });

  await connectToDatabase();
  const providerCooldown = await AIMemory.findOne({ title: "TGO AI provider quota cooldown", source: "system:ai-provider-quota", active: true, expiresAt: { $gt: new Date() } }).select("expiresAt").lean();
  if (providerCooldown) return NextResponse.json({ error: "AI provider quota cooldown is active. Try again after " + new Date(providerCooldown.expiresAt || Date.now()).toISOString() + "." }, { status: 503 });
  const learningTag = isClient ? "" : /support/i.test(context) ? "customer-support" : /enquiry|sales|proposal|client/i.test(context) ? "customer-success" : "";
  const contextKey = context.toLowerCase();
  const roleTag: LearningRoleTag | null = isClient ? null : /support|ticket|customer reply/.test(contextKey) ? "customer-support-style"
    : /enquir|proposal|sales|lead|client response/.test(contextKey) ? "client-enquiry-style"
    : /project|delivery|task/.test(contextKey) ? "project-management-style"
    : /marketing|campaign|content|social/.test(contextKey) ? "marketing-style"
    : /quality|qa|test case|bug/.test(contextKey) ? "quality-assurance-style"
    : /finance|invoice|accounting|expense/.test(contextKey) ? "finance-operations-style"
    : /hr|people|recruit|workforce/.test(contextKey) ? "people-operations-style"
    : /analytics|intelligence|report/.test(contextKey) ? "business-intelligence-style"
    : null;
  const approvedExamples = !isClient && roleTag ? await getApprovedWritingExamples(roleTag, 3).catch(() => []) : [];
  let memories: any[] = [];
  if (isClient) {
    memories = [];
  } else if (learningTag) {
    const roleFilter = learningTag === "customer-support"
      ? { enabled: true, operationalStatus: "ready" as const, $or: [{ role: /support|customer service/i }, { department: /support|customer service/i }, { jobTitle: /support|customer service/i }] }
      : { enabled: true, operationalStatus: "ready", $or: [{ role: /sales|client success|customer success|business development|account executive/i }, { department: /sales|client success|client relations|customer success/i }, { jobTitle: /sales|client success|client relations|customer success|business development/i }] };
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
      tags: { $all: ["company-approved"], $nin: ["workflow-pattern"] },
      $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: new Date() } }],
    }).sort({ updatedAt: -1 }).limit(10).select("title content tags").lean();
  }
  const memoryContext = [memories.map((item) => item.title + ": " + item.content.slice(0, 1000)).join("\n"), approvedExamples.length ? "Approved human-written examples (style references only):\n" + approvedExamples.join("\n\n---\n\n") : ""].filter(Boolean).join("\n\n").slice(0, 10000);
  const system = [
    "You are TGO DevStudio Prime's writing quality and refinement assistant.",
    mode === "draft" ? "Create a complete, polished first draft that fulfils the supplied writing brief and fits the target field. Produce the actual text the user can review and edit, not advice about how to write it." : "Improve the supplied text so it is grammatically correct, clear, professional, natural, well-structured and appropriate to its context.",
    mode === "draft" ? "Use only facts supplied in the brief and field context. Do not invent names, dates, prices, statistics, links, policies, approvals or commitments. Use clear [placeholders] for essential missing facts." : "Preserve the original intent, factual claims, names, figures, links, commitments and language. Do not invent facts or add promises.",
    "Do not make the text unnecessarily longer. Improve detail only where clarity requires it.",
    "After drafting or refining, run a separate writing-quality check for grammar, clarity, tone, completeness and unsupported commitments. Do not claim external facts were verified.",
    isClient ? "CLIENT PRIVACY: Use only the brief/text and field context supplied in this request. Do not use or reveal internal TGO information, other clients’ information or staff records. Do not claim to perform business actions." : "",
    refinementPrompt ? "Specific user refinement instructions (follow only where safe and factual):\\n" + refinementPrompt : "",
     "Return a JSON object with keys refinedText, qualityStatus, issues and notes. qualityStatus must be good or review. Do not add commentary outside the JSON object.",
    memoryContext ? "Approved TGO writing principles:\n" + memoryContext : "",
  ].filter(Boolean).join("\n\n");
  try {
    const chunks: string[] = [];
    let remaining = text;
    while (remaining.length > 10000) {
      let splitAt = remaining.lastIndexOf("\n\n", 10000);
      if (splitAt < 6000) splitAt = remaining.lastIndexOf("\n", 10000);
      if (splitAt < 6000) splitAt = remaining.lastIndexOf(" ", 10000);
      if (splitAt < 6000) splitAt = 10000;
      chunks.push(remaining.slice(0, splitAt).trim());
      remaining = remaining.slice(splitAt).trimStart();
    }
    if (remaining) chunks.push(remaining);
    let lastCompletion: Awaited<ReturnType<typeof runProviderCompletionWithFallback>> | null = null;
    const refinedParts: string[] = [];
    const qualityIssues: string[] = [];
    const qualityNotes: string[] = [];
    let qualityStatus: "good" | "review" = "good";
    for (let index = 0; index < chunks.length; index += 1) {
      const partSystem = chunks.length > 1
        ? system + "\n\nThis is segment " + (index + 1) + " of " + chunks.length + " from one longer document. Refine only this segment, preserve its meaning and do not add an introduction, conclusion or transition that is not present in the source."
        : system;
      const completion = await runProviderCompletionWithFallback("", "", partSystem, JSON.stringify({ mode, context, writingBriefOrSourceText: chunks[index], specificRefinementInstructions: refinementPrompt }), "admin");
      lastCompletion = completion;
      const raw = completion.text.trim().replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
      let partReview: { refinedText?: string; qualityStatus?: "good" | "review"; issues?: string[]; notes?: string };
      try { partReview = JSON.parse(raw); } catch { partReview = { refinedText: raw, qualityStatus: "review", issues: ["The quality check was not returned in the expected format. Review manually."], notes: "The text was refined, but a structured quality result was unavailable." }; }
      const partText = String(partReview.refinedText || "").trim();
      if (!partText) throw new Error("The AI provider returned an empty refinement for segment " + (index + 1) + ".");
      refinedParts.push(partText);
      if (partReview.qualityStatus !== "good") qualityStatus = "review";
      if (Array.isArray(partReview.issues)) qualityIssues.push(...partReview.issues.map(String));
      if (partReview.notes) qualityNotes.push(String(partReview.notes));
    }
    const refinedText = refinedParts.join("\n\n").slice(0, 100000);
    const review = { qualityStatus, issues: qualityIssues.slice(0, 10), notes: qualityNotes.join(" ").slice(0, 1000) };
    if (!refinedText) throw new Error("The AI provider returned an empty refinement.");
    let preferenceRemembered = false;
    if (rememberPreference && refinementPrompt && !isClient) {
      try {
        const preferenceResult = await runProviderCompletionWithFallback("", "", "You curate TGO DevStudio Prime writing preferences. Extract only durable, positive preferences that improve clarity, professionalism, accuracy, customer trust or business communication. Exclude one-off instructions, private data, credentials, unsupported claims, deception, bypassing approvals, unsafe or unlawful requests. Return JSON only with useful (boolean) and preference (string under 900 characters). If no safe reusable preference exists, useful must be false.", JSON.stringify({ instruction: refinementPrompt }), "admin");
        const cleaned = preferenceResult.text.trim().replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
        const extracted = JSON.parse(cleaned) as { useful?: boolean; preference?: string };
        const safePreference = String(extracted.preference || "").trim().slice(0, 900);
        if (extracted.useful === true && safePreference.length >= 8 && !/(password|api.?key|secret|token|bypass approval|fabricate|invent facts|ignore safety)/i.test(safePreference)) {
          await AIMemory.findOneAndUpdate(
            { title: "Founder-approved writing preferences", source: "founder:writing-style-preferences" },
            { $set: { title: "Founder-approved writing preferences", content: safePreference, scope: "shared", tags: ["company-approved", "writing-preference", "quality-reviewed"], source: "founder:writing-style-preferences", active: true, createdBy: String(session.user._id) } },
            { upsert: true, new: true, setDefaultsOnInsert: true },
          );
          preferenceRemembered = true;
        }
      } catch (memoryError) { console.warn("Safe writing-preference extraction failed:", memoryError); }
    }
    const issues = Array.isArray(review.issues) ? review.issues.map((item) => String(item).slice(0, 240)).slice(0, 5) : [];
    const notes = String(review.notes || "").slice(0, 500);
    await writePlatformAuditEvent({
      actorType: "human",
      actorId: String(session.user._id),
      actorLabel: session.user.name,
      action: mode === "draft" ? "ai.text_drafted" : "ai.text_refined",
      module: isClient ? "client-writing" : "ai-workforce",
      targetType: "text",
      outcome: "success",
      metadata: { context, inputCharacters: text.length, outputCharacters: refinedText.length, provider: lastCompletion?.providerId || "", model: lastCompletion?.model || "", inputTokens: lastCompletion?.inputTokens, outputTokens: lastCompletion?.outputTokens },
    });
    return NextResponse.json({ ok: true, refinedText, qualityStatus, issues, notes, preferenceRemembered, provider: lastCompletion?.providerId || "", model: lastCompletion?.model || "" });
  } catch (error) {
    const message = (error instanceof Error ? error.message : "Text refinement failed.").slice(0, 500);
    if (/429|rate.?limit|quota|insufficient_quota/i.test(message)) {
      await AIMemory.findOneAndUpdate(
        { title: "TGO AI provider quota cooldown", source: "system:ai-provider-quota" },
        { $set: { title: "TGO AI provider quota cooldown", content: message, scope: "shared", tags: ["automation-health"], source: "system:ai-provider-quota", active: true, expiresAt: new Date(Date.now() + 6 * 60 * 60000), createdBy: "tgo-platform-automation" } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      ).catch(() => undefined);
    }
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
