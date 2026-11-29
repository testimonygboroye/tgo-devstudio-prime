import { NextRequest, NextResponse } from "next/server";
import { authorizePlatformCron } from "@/lib/platform/cronAuth";
import { connectToDatabase } from "@/lib/db";
import { AIAgent, AITask } from "@/models/AIWorkforce";
import { AIMemory } from "@/models/AIKnowledge";
import AIAutomationSchedule from "@/models/AIAutomationSchedule";
import { runProviderCompletionWithFallback } from "@/lib/ai/provider-runtime";
import { notifyFounders } from "@/lib/platform/notifications";
import { getAdminBasePath } from "@/lib/adminPath";
import { buildPlatformAutomationSnapshot } from "@/lib/ai/automation-snapshot";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 50;
const MAX_SCHEDULES_PER_TICK = 2;

function defaultPlan(agent: { role?: string; department?: string; jobTitle?: string }) {
  const identity = [agent.role, agent.jobTitle, agent.department].filter(Boolean).join(" ").toLowerCase();
  if (/support|customer service|customer success/.test(identity)) return null;
  if (/sales|business development|account executive/.test(identity)) return null;
  if (/security|cybersecurity/.test(identity)) return { title: "Hourly security posture review", intervalMinutes: 60, prompt: "Review the supplied site and operations snapshot for availability and security-related anomalies. Separate confirmed evidence from hypotheses. Recommend safe remediation; never change security settings." };
  if (/quality assurance|\bqa\b|testing|site quality/.test(identity)) return { title: "Website quality and route health review", intervalMinutes: 360, prompt: "Review website HTTP checks and operational activity for availability and quality risks. Report only evidence in the snapshot and list reproducible checks for a human." };
  if (/devops|cloud engineer|website operations|platform operations/.test(identity)) return { title: "Platform reliability and operations review", intervalMinutes: 360, prompt: "Review public site availability and the available platform operations snapshot. Identify reliability risks and safe, evidence-based remediation steps. Do not change production or security settings." };
  if (/seo|search engine/.test(identity)) return { title: "Daily SEO health review", intervalMinutes: 1440, scheduleTime: "08:00", prompt: "Review public site availability, robots.txt, sitemap.xml and available activity metrics. Identify technical SEO risks. Do not claim Google Search Console data was reviewed unless present." };
  if (/marketing|content/.test(identity)) return { title: "Daily marketing performance review", intervalMinutes: 1440, scheduleTime: "10:00", prompt: "Review available website activity and operational snapshot. Recommend a focused marketing/content plan and measurable next actions. Do not publish or contact anyone." };
  if (/finance|accounting|bookkeep/.test(identity)) return { title: "Daily finance operations review", intervalMinutes: 1440, scheduleTime: "17:00", prompt: "Review aggregate invoice and expense record counts. Do not infer revenue, balances or profit from record counts. Identify missing reconciliations and approvals." };
  if (/human resources|\bhr\b|workforce|people operations/.test(identity)) return { title: "Daily workforce operations review", intervalMinutes: 1440, scheduleTime: "09:30", prompt: "Review active staff count and recent workforce audit events. Identify onboarding, coverage and workload risks without exposing employee personal information." };
  if (/project manager|project management|project operations|delivery/.test(identity)) return { title: "Project delivery health review", intervalMinutes: 240, prompt: "Review active delivery project counts, open support tickets and pending client enquiries. Identify delivery risks and next steps; do not modify records." };
  if (/business intelligence|\bbi\b|analyst|intelligence/.test(identity)) return { title: "Daily business intelligence briefing", intervalMinutes: 1440, scheduleTime: "18:00", prompt: "Prepare a concise business intelligence briefing from the supplied snapshot. Highlight trends only when supported by comparable data; state limitations clearly." };
  return { title: "Daily operations and platform health review", intervalMinutes: 1440, scheduleTime: "07:00", prompt: "Review the supplied live operational snapshot. Identify the three most important risks, opportunities and recommended next actions for the founder." };
}

function nextRunForSchedule(schedule: { scheduleTime?: string; timezone?: string; intervalMinutes?: number }, from: Date) {
  if (!schedule.scheduleTime) return new Date(from.getTime() + Math.max(15, Math.min(10080, schedule.intervalMinutes || 1440)) * 60000);
  const timezone = schedule.timezone || "Africa/Lagos";
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(from);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value || 0);
  const [hour, minute] = schedule.scheduleTime.split(":").map(Number);
  const localTarget = new Date(Date.UTC(get("year"), get("month") - 1, get("day"), hour, minute));
  const utcOffsetMinutes = timezone === "Africa/Lagos" ? 60 : 0;
  let target = new Date(localTarget.getTime() - utcOffsetMinutes * 60000);
  if (target <= from) target = new Date(target.getTime() + 86400000);
  return target;
}


export async function GET(request: NextRequest) {
  if (!(await authorizePlatformCron(request))) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  await connectToDatabase();
  const now = new Date();
  const providerCooldown = await AIMemory.findOne({ title: "TGO AI provider quota cooldown", source: "system:ai-provider-quota", active: true, expiresAt: { $gt: now } }).select("expiresAt").lean();
  if (providerCooldown) return NextResponse.json({ status: "ok", processed: 0, paused: true, reason: "Provider quota cooldown is active.", retryAt: providerCooldown.expiresAt });
  const eligibleAgents = await AIAgent.find({ enabled: true, operationalStatus: "ready" }).select("_id role department jobTitle createdBy executionConfig").limit(100);
  let provisionedSchedules = 0;
  for (const agent of eligibleAgents) {
    const plan = defaultPlan(agent);
    if (!plan || await AIAutomationSchedule.exists({ agentId: agent._id })) continue;
    try {
      await AIAutomationSchedule.create({
        agentId: agent._id,
        createdBy: agent.createdBy,
        title: plan.title,
        prompt: plan.prompt,
        intervalMinutes: plan.intervalMinutes,
        scheduleTime: "scheduleTime" in plan ? plan.scheduleTime : undefined,
        timezone: "Africa/Lagos",
        enabled: true,
        nextRunAt: now, // First baseline review runs on the next five-minute automation tick; later runs follow the configured cadence.
      });
      agent.executionConfig.scheduleEnabled = true;
      await agent.save();
      provisionedSchedules++;
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error; // Another cron instance created the unique schedule first.
    }
  }
  const snapshot = await buildPlatformAutomationSnapshot();
  const due = await AIAutomationSchedule.find({ enabled: true, nextRunAt: { $lte: now } }).sort({ nextRunAt: 1 }).limit(MAX_SCHEDULES_PER_TICK).select("_id").lean();
  const results: Array<{ scheduleId: string; status: string; taskId?: string; reason?: string }> = [];

  for (const item of due) {
    // Atomic claim: another Render/Vercel instance or overlapping cron cannot run this schedule twice.
    const schedule = await AIAutomationSchedule.findOneAndUpdate(
      { _id: item._id, enabled: true, nextRunAt: { $lte: now } },
      { $set: { lastRunAt: now, nextRunAt: new Date(now.getTime() + 15 * 60000) } },
      { new: true }
    );
    if (!schedule) continue;
    // Keep a minimum safe retry interval if an individual schedule is malformed.
    schedule.nextRunAt = nextRunForSchedule(schedule, now);
    await schedule.save();

    const agent = await AIAgent.findById(schedule.agentId);
    if (!agent || !agent.enabled || agent.operationalStatus !== "ready" || !agent.executionConfig?.scheduleEnabled) {
      const reason = "Employee is disabled, not readiness-verified, or not enabled for scheduled execution.";
      schedule.lastError = reason; await schedule.save();
      await notifyFounders({ category: "ai-task-failed", title: "Scheduled AI employee is not ready", body: (agent?.name || "An AI employee") + ": " + reason, href: getAdminBasePath() + "/ai-workforce", actionLabel: "Review employee readiness", priority: "high", requiresAction: true, sourceType: "AIAutomationSchedule", sourceId: String(schedule._id) }).catch(() => undefined);
      results.push({ scheduleId: String(schedule._id), status: "skipped", reason });
      continue;
    }

    const dayStart = new Date(now); dayStart.setUTCHours(0, 0, 0, 0);
    const usage = await AITask.aggregate([
      { $match: { agentId: agent._id, createdAt: { $gte: dayStart }, status: { $in: ["completed", "running"] } } },
      { $group: { _id: null, tokens: { $sum: { $add: [{ $ifNull: ["$inputTokens", 0] }, { $ifNull: ["$outputTokens", 0] }] } } } },
    ]);
    const dailyLimit = Math.min(Number(agent.executionConfig?.maxDailyTokens || agent.maxDailyTokens || 100000), Number(agent.maxDailyTokens || 100000));
    if (Number(usage[0]?.tokens || 0) >= dailyLimit) {
      const reason = "Daily token budget reached; scheduled run was safely skipped.";
      schedule.lastError = reason; await schedule.save();
      results.push({ scheduleId: String(schedule._id), status: "skipped", reason });
      continue;
    }

    const running = await AITask.countDocuments({ agentId: agent._id, status: "running" });
    if (running >= Math.max(1, Number(agent.executionConfig?.maxConcurrentTasks || 1))) {
      const reason = "Employee is already at its configured concurrent-task limit.";
      schedule.lastError = reason; await schedule.save();
      results.push({ scheduleId: String(schedule._id), status: "skipped", reason });
      continue;
    }

    const sharedScopes = agent.memoryConfig?.sharedMemoryScopes?.length ? agent.memoryConfig.sharedMemoryScopes : ["company-approved"];
    const memoryScope = agent.workspaceId
      ? { $or: [{ workspaceId: agent.workspaceId }, { workspaceId: { $exists: false } }] }
      : { workspaceId: { $exists: false } };
    const memoryAccess = [
      { scope: "agent" as const, agentId: agent._id },
      ...(agent.memoryConfig?.identityKey ? [{ scope: "agent" as const, agentMemoryKey: agent.memoryConfig.identityKey }] : []),
      { scope: "shared" as const, $and: [memoryScope, { $or: [{ tags: { $in: sharedScopes } }, { tags: { $size: 0 } }] }] },
    ];
    const memoryFilter = {
      active: true,
      $and: [
        { $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }] },
        { $or: memoryAccess },
      ],
    } as never;
    const memories = agent.memoryConfig?.enabled
      ? await AIMemory.find(memoryFilter)
          .sort({ updatedAt: -1 }).limit(20).select("title content scope tags").lean()
      : [];
    const memoryContext = memories.map((memory, index) => "MEMORY " + (index + 1) + " — " + memory.title + "\n" + String(memory.content).slice(0, 2500)).join("\n\n").slice(0, 14000);

    const task = await AITask.create({
      agentId: agent._id,
      agentMemoryKey: agent.memoryConfig?.identityKey || agent.memoryKey || undefined,
      title: schedule.title,
      input: schedule.prompt,
      status: "running",
      requestedBy: schedule.createdBy,
      startedAt: new Date(),
      executionAttempts: 1,
      inputTokens: 0,
      outputTokens: 0,
    });

    try {
      const safeSystem = [
        agent.systemInstructions || "",
        memoryContext ? "APPROVED ROLE MEMORY CONTEXT:\n" + memoryContext : "",
        "AUTOMATED SCHEDULED RUN: You are performing a recurring, text-only monitoring/reporting task.",
        "Do not claim to have inspected live systems, websites, databases, inboxes, analytics, files, or external services unless their data is included in the task prompt.",
        "Do not send messages, publish content, spend money, modify records, change permissions, deploy code, or perform external actions.",
        "Produce a concise, evidence-aware report. Clearly label missing data and decisions requiring founder approval.",
      ].filter(Boolean).join("\n\n");
      const completion = await runProviderCompletionWithFallback(
        "",
        "",
        safeSystem,
        "SCHEDULED TASK: " + schedule.title + "\n\nINSTRUCTIONS:\n" + schedule.prompt + "\n\nLIVE PLATFORM SNAPSHOT (JSON):\n" + JSON.stringify(snapshot).slice(0, 18000) + "\n\nRun timestamp (UTC): " + now.toISOString(),
        "admin"
      );
      task.status = "completed";
      task.result = completion.text.slice(0, 50000);
      task.inputTokens = completion.inputTokens;
      task.outputTokens = completion.outputTokens;
      task.providerRequestId = completion.providerRequestId;
      task.completedAt = new Date();
      await task.save();
      schedule.lastTaskId = task._id;
      schedule.lastError = "";
      await schedule.save();
      await notifyFounders({ category: "ai-task-completed", title: "Scheduled AI employee report is ready", body: agent.name + " completed: " + schedule.title, href: getAdminBasePath() + "/ai-workforce", actionLabel: "Review report", priority: "normal", sourceType: "AITask", sourceId: String(task._id) }).catch(() => undefined);
      results.push({ scheduleId: String(schedule._id), status: "completed", taskId: String(task._id) });
    } catch (error) {
      const message = (error instanceof Error ? error.message : "Scheduled AI task failed.").slice(0, 1800);
      task.status = "failed"; task.error = message; task.completedAt = new Date(); await task.save();
      schedule.lastTaskId = task._id; schedule.lastError = message;
      const providerQuotaFailure = /429|rate.?limit|quota|insufficient_quota/i.test(message);
      if (providerQuotaFailure) {
        schedule.nextRunAt = new Date(now.getTime() + 6 * 60 * 60000);
        await AIMemory.findOneAndUpdate(
          { title: "TGO AI provider quota cooldown", source: "system:ai-provider-quota" },
          { $set: { title: "TGO AI provider quota cooldown", content: message.slice(0, 1000), scope: "shared", tags: ["automation-health"], source: "system:ai-provider-quota", active: true, expiresAt: new Date(now.getTime() + 6 * 60 * 60000), createdBy: "tgo-platform-automation" } },
          { upsert: true, new: true, setDefaultsOnInsert: true },
        ).catch(() => undefined);
      }
      await schedule.save();
      await notifyFounders({ category: "ai-task-failed", title: "Scheduled AI employee task failed", body: agent.name + " could not complete: " + schedule.title + ". " + message.slice(0, 240), href: getAdminBasePath() + "/ai-workforce", actionLabel: "Review failed run", priority: "high", requiresAction: true, sourceType: "AITask", sourceId: String(task._id), dedupeKey: providerQuotaFailure ? "ai-schedule-provider-quota:" + now.toISOString().slice(0, 10) : "ai-schedule-failed:" + String(task._id) }).catch(() => undefined);
      results.push({ scheduleId: String(schedule._id), status: "failed", taskId: String(task._id), reason: message });
      if (providerQuotaFailure) break;
    }
  }
  return NextResponse.json({ status: "ok", provisionedSchedules, snapshotAt: snapshot.generatedAt, processed: results.length, results });
}
