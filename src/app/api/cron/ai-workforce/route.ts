import { NextRequest, NextResponse } from "next/server";
import { authorizePlatformCron } from "@/lib/platform/cronAuth";
import { connectToDatabase } from "@/lib/db";
import { AIAgent, AITask } from "@/models/AIWorkforce";
import { AIMemory } from "@/models/AIKnowledge";
import AIAutomationSchedule from "@/models/AIAutomationSchedule";
import { runProviderCompletionWithFallback } from "@/lib/ai/provider-runtime";
import { notifyFounders } from "@/lib/platform/notifications";
import { getAdminBasePath } from "@/lib/adminPath";
import { getSiteUrl } from "@/lib/siteUrl";
import ClientProfile from "@/models/ClientProfile";
import ClientEnquiry from "@/models/ClientEnquiry";
import SupportTicket from "@/models/SupportTicket";
import DeliveryProject from "@/models/DeliveryProject";
import FinanceInvoice from "@/models/FinanceInvoice";
import FinanceApproval from "@/models/FinanceApproval";
import FinanceExpense from "@/models/FinanceExpense";
import IntegrationConnection from "@/models/IntegrationConnection";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const MAX_SCHEDULES_PER_TICK = 2;

const PROVIDER_COOLDOWN_TITLE = "TGO AI provider quota cooldown";
const PROVIDER_COOLDOWN_SOURCE = "system:ai-provider-quota";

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



async function collectVerifiedEvidence(agent: { permissions?: string[] }) {
  const permissions = new Set(agent.permissions || []);
  const sections: string[] = [];
  if (permissions.has("site.routes.health_check")) {
    const base = getSiteUrl().replace(/\/$/, "");
    const paths = ["/", "/services", "/projects", "/blog", "/contact", "/client/login", "/admin/login"];
    const checks = await Promise.all(paths.map(async (path) => {
      const started = Date.now();
      try {
        const response = await fetch(base + path, { headers: { "User-Agent": "TGO-AI-Workforce-Monitor/1.0" }, redirect: "manual", signal: AbortSignal.timeout(8000) });
        const html = (response.headers.get("content-type") || "").includes("text/html") ? await response.text() : "";
        const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 140) || "missing";
        const description = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)?.[1]?.slice(0, 180) || "missing";
        const canonical = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i)?.[1] || "missing";
        const h1Count = (html.match(/<h1(?:\s|>)/gi) || []).length;
        const noindex = /<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i.test(html);
        return { path, status: response.status, latencyMs: Date.now() - started, title, description, canonical, h1Count, noindex, securityHeaders: {
          hsts: Boolean(response.headers.get("strict-transport-security")),
          csp: Boolean(response.headers.get("content-security-policy")),
          nosniff: response.headers.get("x-content-type-options") || "missing",
          frameOptions: response.headers.get("x-frame-options") || "missing",
        } };
      } catch (error) {
        return { path, status: 0, latencyMs: Date.now() - started, error: error instanceof Error ? error.message : "Request failed" };
      }
    }));
    sections.push("PUBLIC WEBSITE ROUTE AND SEO CHECKS (live HTTP evidence):\\n" + JSON.stringify(checks));
  }
  if (permissions.has("clients.read_summary")) {
    const [clients, enquiries, support] = await Promise.all([
      ClientProfile.countDocuments({}),
      ClientEnquiry.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      SupportTicket.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    ]);
    sections.push("CLIENT OPERATIONS SUMMARY (counts only; no personal data):\\n" + JSON.stringify({ totalClientProfiles: clients, enquiriesByStatus: enquiries, supportTicketsByStatus: support }));
  }
  if (permissions.has("projects.read_summary")) {
    const projects = await DeliveryProject.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]);
    sections.push("PROJECT DELIVERY SUMMARY (counts only):\\n" + JSON.stringify({ projectsByStatus: projects }));
  }
  if (permissions.has("finance.summary.read")) {
    const [invoices, approvals, expenses] = await Promise.all([
      FinanceInvoice.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      FinanceApproval.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      FinanceExpense.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    ]);
    sections.push("FINANCE OPERATIONS SUMMARY (counts only; no amounts or payment details):\\n" + JSON.stringify({ invoicesByStatus: invoices, approvalsByStatus: approvals, expensesByStatus: expenses }));
  }
  if (permissions.has("integrations.status.read")) {
    const integrations = await IntegrationConnection.find({}).select("provider status updatedAt").limit(40).lean();
    sections.push("INTEGRATION HEALTH (provider and status only; no credentials):\\n" + JSON.stringify(integrations.map((item) => ({ provider: item.provider, status: item.status, updatedAt: item.updatedAt }))));
  }
  return sections.length ? sections.join("\\n\\n") : "No live system evidence is available for this employee's current permission scope. Do not infer or invent activity.";
}

export async function GET(request: NextRequest) {
  if (!(await authorizePlatformCron(request))) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  await connectToDatabase();
  const now = new Date();
  // Provision one default schedule per ready company AI employee. Upsert makes this safe
  // when the five-minute Cloudflare trigger overlaps or retries.
  const readyAgents = await AIAgent.find({ enabled: true, operationalStatus: "ready", assignedUserId: { $exists: false } });
  for (const agent of readyAgents) {
    if (agent.executionConfig?.scheduleEnabled === false) continue;
    const plan = defaultPlan({ role: agent.role, department: agent.department, jobTitle: agent.jobTitle });
    if (!plan) continue;
    await AIAutomationSchedule.findOneAndUpdate(
      { agentId: agent._id },
      { $setOnInsert: {
        agentId: agent._id,
        createdBy: String(agent.createdBy || "tgo-platform-automation"),
        title: plan.title,
        prompt: plan.prompt,
        intervalMinutes: plan.intervalMinutes,
        scheduleTime: plan.scheduleTime,
        timezone: "Africa/Lagos",
        enabled: true,
        nextRunAt: nextRunForSchedule({ scheduleTime: plan.scheduleTime, timezone: "Africa/Lagos", intervalMinutes: plan.intervalMinutes }, now),
      } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
  }
  const providerCooldown = await AIMemory.findOne({ title: PROVIDER_COOLDOWN_TITLE, source: PROVIDER_COOLDOWN_SOURCE, active: true, expiresAt: { $gt: now } }).select("content expiresAt").lean();
  if (providerCooldown) return NextResponse.json({ status: "ok", processed: 0, paused: true, reason: "Provider quota cooldown is active.", retryAt: providerCooldown.expiresAt });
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
    schedule.nextRunAt = new Date(now.getTime() + Math.max(15, Math.min(10080, schedule.intervalMinutes || 1440)) * 60000);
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
      const evidenceContext = await collectVerifiedEvidence(agent);
      const completion = await runProviderCompletionWithFallback(
        "",
        "",
        safeSystem,
        "SCHEDULED TASK: " + schedule.title + "\n\nINSTRUCTIONS:\n" + schedule.prompt + "\n\nVERIFIED PLATFORM EVIDENCE:\n" + evidenceContext + "\n\nRun timestamp (UTC): " + now.toISOString(),
        "admin"
      );
      task.input = (schedule.prompt + "\n\nVERIFIED PLATFORM EVIDENCE:\n" + evidenceContext).slice(0, 12000);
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
      if (providerQuotaFailure) schedule.nextRunAt = new Date(now.getTime() + 6 * 60 * 60000);
      await schedule.save();
      if (providerQuotaFailure) {
        await AIMemory.findOneAndUpdate(
          { title: PROVIDER_COOLDOWN_TITLE, source: PROVIDER_COOLDOWN_SOURCE },
          { $set: { title: PROVIDER_COOLDOWN_TITLE, content: message.slice(0, 1000), scope: "shared", tags: ["automation-health"], source: PROVIDER_COOLDOWN_SOURCE, active: true, expiresAt: new Date(now.getTime() + 6 * 60 * 60000), createdBy: "tgo-platform-automation" } },
          { upsert: true, new: true, setDefaultsOnInsert: true },
        );
      }
      await notifyFounders({ category: "ai-task-failed", title: providerQuotaFailure ? "AI provider quota reached — workforce tasks paused" : "Scheduled AI employee task failed", body: providerQuotaFailure ? "Scheduled reports are paused for six hours to avoid repeated provider charges and failure notifications. " + message.slice(0, 180) : agent.name + " could not complete: " + schedule.title + ". " + message.slice(0, 240), href: getAdminBasePath() + "/ai-workforce", actionLabel: "Review AI workforce", priority: "high", requiresAction: true, sourceType: "AITask", sourceId: String(task._id), dedupeKey: providerQuotaFailure ? "ai-schedule-provider-quota:" + now.toISOString().slice(0, 10) : "ai-schedule-failed:" + String(task._id) }).catch(() => undefined);
      results.push({ scheduleId: String(schedule._id), status: "failed", taskId: String(task._id), reason: message });
      if (providerQuotaFailure) break;
    }
  }
  return NextResponse.json({ status: "ok", processed: results.length, results });
}
