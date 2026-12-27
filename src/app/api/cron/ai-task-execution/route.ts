import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { authorizePlatformCron } from "@/lib/platform/cronAuth";
import { getSiteUrl } from "@/lib/siteUrl";
import { AIAgent, AITask } from "@/models/AIWorkforce";
import { AIMemory } from "@/models/AIKnowledge";
import { writePlatformAuditEvent } from "@/lib/platform/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 50;

const SAFE_BOUNDED_OPERATIONS = new Set([
  "workforce.directory.read",
  "workforce.recruitment.read",
  "governance.contracts.read",
  "clients.read_summary",
  "projects.read_summary",
  "finance.summary.read",
  "integrations.status.read",
  "github.repository.read",
  "github.file.read",
  "site.routes.health_check",
]);

export async function GET(request: NextRequest) {
  if (!(await authorizePlatformCron(request))) return NextResponse.json({ status: "error", message: "Unauthorized." }, { status: 401 });
  await connectToDatabase();
  const now = new Date();
  const cooldown = await AIMemory.findOne({ title: "TGO AI provider quota cooldown", source: "system:ai-provider-quota", active: true, expiresAt: { $gt: now } }).select("expiresAt").lean();
  if (cooldown) return NextResponse.json({ status: "ok", processed: 0, paused: true, reason: "AI provider quota cooldown is active.", retryAt: cooldown.expiresAt });

  // Text-only communications tasks are owned by the dedicated recovery worker.
  // Keep them out of this generic executor so its bounded queue cannot bypass
  // the communications worker's retry/backoff and conversation recovery path.
  let task = await AITask.findOne({
    status: "queued",
    approvedBy: { $exists: true, $ne: "" },
    $or: [
      { "operationPayload.source": { $ne: "communications" } },
      { operation: { $exists: true, $nin: [null, ""] } },
    ],
  }).sort({ createdAt: 1 });
  if (!task) {
    const candidates = await AITask.find({ status: "awaiting_approval", operation: { $in: [...SAFE_BOUNDED_OPERATIONS] } }).sort({ createdAt: 1 }).limit(10);
    for (const candidate of candidates) {
      const agent = await AIAgent.findOne({ _id: candidate.agentId, enabled: true, operationalStatus: "ready", autonomyLevel: "bounded" }).select("permissions");
      if (!agent || !candidate.operation || !SAFE_BOUNDED_OPERATIONS.has(candidate.operation) || !agent.permissions.includes(candidate.operation)) continue;
      const approved = await AITask.findOneAndUpdate(
        { _id: candidate._id, status: "awaiting_approval" },
        { $set: { status: "queued", approvedBy: "TGO bounded read-only autonomy policy" } },
        { returnDocument: "after" },
      );
      if (approved) {
        await writePlatformAuditEvent({ actorType: "system", actorId: "tgo-bounded-autonomy-policy", actorLabel: "TGO Bounded Autonomy Policy", action: "ai.task.auto_approved", module: "ai-workforce", targetType: "AITask", targetId: String(approved._id), outcome: "success", metadata: { agentId: String(agent._id), operation: candidate.operation, policy: "bounded-read-only", reason: "Agent has explicit bounded autonomy and the operation is read-only and permission-granted." } }).catch(() => undefined);
        task = approved;
        break;
      }
    }
  }

  if (!task) return NextResponse.json({ status: "ok", processed: 0, message: "No human-approved or bounded read-only AI tasks are waiting." });

  const agent = await AIAgent.findOne({ _id: task.agentId, enabled: true, operationalStatus: "ready" }).select("name role permissions");
  if (!agent) return NextResponse.json({ status: "ok", processed: 0, skipped: 1, reason: "Assigned AI employee is not currently enabled and ready." });

  try {
    const response = await fetch(new URL("/api/platform/ai-workforce", getSiteUrl()), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: request.headers.get("authorization") || "",
        "User-Agent": "TGO-AI-Task-Executor/1.0",
      },
      body: JSON.stringify({ action: "task.execute", taskId: String(task._id) }),
      redirect: "manual",
      signal: AbortSignal.timeout(45000),
    });
    const raw = await response.text();
    let payload: Record<string, unknown> | null = null;
    try { payload = JSON.parse(raw) as Record<string, unknown>; } catch { /* Report invalid internal responses below. */ }
    const updated = await AITask.findById(task._id).select("status error result").lean();
    const ok = response.ok && payload?.status === "ok" && updated?.status === "completed";
    return NextResponse.json({
      status: "ok",
      processed: 1,
      results: [{
        taskId: String(task._id),
        agent: agent.name,
        role: agent.role,
        operation: task.operation || "text-only",
        status: ok ? "completed" : updated?.status === "running" ? "running" : "failed",
        detail: ok ? "Task completed and recorded." : String(payload?.message || updated?.error || raw).slice(0, 1200),
      }],
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "AI task execution failed.";
    return NextResponse.json({ status: "ok", processed: 1, results: [{ taskId: String(task._id), status: "failed", detail: message.slice(0, 1200) }] });
  }
}
