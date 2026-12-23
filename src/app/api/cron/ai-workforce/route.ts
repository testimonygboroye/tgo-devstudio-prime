import { NextRequest, NextResponse } from "next/server";
import { authorizePlatformCron } from "@/lib/platform/cronAuth";
import { connectToDatabase } from "@/lib/db";
import { AIAgent, AITask } from "@/models/AIWorkforce";
import { AIMemory } from "@/models/AIKnowledge";
import AIAutomationSchedule from "@/models/AIAutomationSchedule";
import AIAutomationControl from "@/models/AIAutomationControl";
import { calculateNextAutomationRun } from "@/lib/platform/automationSchedule";
import { runProviderCompletionWithFallback } from "@/lib/ai/provider-runtime";
import { notifyFounders } from "@/lib/platform/notifications";
import { getAdminBasePath } from "@/lib/adminPath";
import { getSiteUrl } from "@/lib/siteUrl";
import { AIChatSession, AIChatbotConfig } from "@/models/AIChatbot";
import ClientProfile from "@/models/ClientProfile";
import ClientEnquiry from "@/models/ClientEnquiry";
import SupportTicket from "@/models/SupportTicket";
import DeliveryProject from "@/models/DeliveryProject";
import FinanceInvoice from "@/models/FinanceInvoice";
import FinanceApproval from "@/models/FinanceApproval";
import FinanceExpense from "@/models/FinanceExpense";
import IntegrationConnection from "@/models/IntegrationConnection";
import { UnifiedConversation, UnifiedMessage } from "@/models/UnifiedConversation";
import User from "@/models/User";
import Role from "@/models/Role";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 50;
const MAX_SCHEDULES_PER_TICK = 2;

const PROVIDER_COOLDOWN_TITLE = "TGO AI provider quota cooldown";
const PROVIDER_COOLDOWN_SOURCE = "system:ai-provider-quota";

async function collectVerifiedEvidence(agent: { permissions?: string[] }) {
  const permissions = new Set(agent.permissions || []);
  const sections: string[] = [];
  if (permissions.has("site.routes.health_check")) {
    const base = getSiteUrl().replace(/\/$/, "");
    const paths = ["/", "/services", "/projects", "/blog", "/contact", "/client/login", "/admin/login", "/robots.txt", "/sitemap.xml"];
    const checks = await Promise.all(paths.map(async (path) => {
      const started = Date.now();
      try {
        const response = await fetch(base + path, { headers: { "User-Agent": "TGO-AI-Workforce-Monitor/1.0" }, redirect: "manual", signal: AbortSignal.timeout(8000) });
        const responseBody = await response.text();
        const html = (response.headers.get("content-type") || "").includes("text/html") ? responseBody : "";
        const resourcePreview = ["/robots.txt", "/sitemap.xml"].includes(path) ? responseBody.slice(0, 2500) : "";
        const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 140) || "missing";
        const description = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)?.[1]?.slice(0, 180) || "missing";
        const canonical = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i)?.[1] || "missing";
        const h1Count = (html.match(/<h1(?:\s|>)/gi) || []).length;
        const noindex = /<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i.test(html);
        return { path, status: response.status, latencyMs: Date.now() - started, title, description, canonical, h1Count, noindex, resourcePreview, securityHeaders: {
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
    const integrations = await IntegrationConnection.find({}).select("providerId status updatedAt").limit(40).lean();
    sections.push("INTEGRATION HEALTH (provider and status only; no credentials):\\n" + JSON.stringify(integrations.map((item) => ({ providerId: item.providerId, status: item.status, updatedAt: item.updatedAt }))));
  }
  return sections.length ? sections.join("\\n\\n") : "No live system evidence is available for this employee's current permission scope. Do not infer or invent activity.";
}

export async function GET(request: NextRequest) {
  if (!(await authorizePlatformCron(request))) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  await connectToDatabase();
  const now = new Date();
  // Chatbot-only retention sweep. This never touches human/AI team messaging.
  const chatbotConfigs = await AIChatbotConfig.find({}).select("scope retentionDays").lean();
  const chatbotScopes = ["public", "client", "admin", "workforce"] as const;
  const chatbotRetention = await Promise.all(chatbotScopes.map(async (scope) => {
    const configured = chatbotConfigs.find((item) => item.scope === scope);
    const days = Math.max(7, Math.min(90, Number(configured?.retentionDays) || 90));
    const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    const result = await AIChatSession.deleteMany({ scope: scope as import("@/models/AIChatbot").AIChatbotScope, updatedAt: { $lt: cutoff } });
    return { scope, retentionDays: days, deletedSessions: result.deletedCount || 0 };
  }));

  const automationControl = await AIAutomationControl.findOne({ key: "global" }).select("automationEnabled reportingEnabled").lean();
  if (automationControl?.automationEnabled === false) return NextResponse.json({ status: "paused", processed: 0, reason: "Founder paused all scheduled AI employee automation." });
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
    schedule.nextRunAt = calculateNextAutomationRun(schedule, now);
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
      if (automationControl?.reportingEnabled !== false && schedule.reportingEnabled !== false) {
        const founderRole = await Role.findOne({ isFounderRole: true }).select("_id").lean();
        const founders = founderRole ? await User.find({ role: founderRole._id, accountType: "staff", isBanned: { $ne: true } }).select("_id name").lean() : [];
        for (const founder of founders) {
          let conversation = await UnifiedConversation.findOne({ kind: "automation", aiAgentId: agent._id, memberIds: founder._id });
          if (!conversation) conversation = await UnifiedConversation.create({ kind: "automation", title: agent.name, createdBy: founder._id, memberIds: [founder._id], aiAgentId: agent._id });
          await UnifiedMessage.create({ conversationId: conversation._id, senderType: "ai", senderLabel: agent.name, body: "AUTOMATION REPORT · COMPLETED\n" + schedule.title + "\n\n" + completion.text.slice(0, 11000) + "\n\nTask reference: " + String(task._id), status: "sent", readBy: [] });
          conversation.lastMessageAt = new Date();
          await conversation.save();
        }
        await notifyFounders({ category: "ai-task-completed", title: "Scheduled AI employee report is ready", body: agent.name + " completed: " + schedule.title, href: getAdminBasePath() + "/messages", actionLabel: "Open AI Team messages", priority: "normal", sourceType: "AITask", sourceId: String(task._id) }).catch(() => undefined);
      }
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
      if (automationControl?.reportingEnabled !== false && schedule.reportingEnabled !== false) {
        const founderRole = await Role.findOne({ isFounderRole: true }).select("_id").lean();
        const founders = founderRole ? await User.find({ role: founderRole._id, accountType: "staff", isBanned: { $ne: true } }).select("_id").lean() : [];
        for (const founder of founders) {
          let conversation = await UnifiedConversation.findOne({ kind: "automation", aiAgentId: agent._id, memberIds: founder._id });
          if (!conversation) conversation = await UnifiedConversation.create({ kind: "automation", title: agent.name, createdBy: founder._id, memberIds: [founder._id], aiAgentId: agent._id });
          await UnifiedMessage.create({ conversationId: conversation._id, senderType: "system", senderLabel: "TGO Automation", body: "AUTOMATION REPORT · FAILED\n" + schedule.title + "\n\n" + message + "\n\nTask reference: " + String(task._id), status: "sent", readBy: [] });
          conversation.lastMessageAt = new Date();
          await conversation.save();
        }
      }
            await notifyFounders({ category: "ai-task-failed", title: providerQuotaFailure ? "AI provider quota reached — workforce tasks paused" : "Scheduled AI employee task failed", body: providerQuotaFailure ? "Scheduled reports are paused for six hours to avoid repeated provider charges and failure notifications. " + message.slice(0, 180) : agent.name + " could not complete: " + schedule.title + ". " + message.slice(0, 240), href: getAdminBasePath() + "/messages", actionLabel: "Open AI Team messages", priority: "high", requiresAction: true, sourceType: "AITask", sourceId: String(task._id), dedupeKey: providerQuotaFailure ? "ai-schedule-provider-quota:" + now.toISOString().slice(0, 10) : "ai-schedule-failed:" + String(task._id) }).catch(() => undefined);
      results.push({ scheduleId: String(schedule._id), status: "failed", taskId: String(task._id), reason: message });
      if (providerQuotaFailure) break;
    }
  }
  return NextResponse.json({ status: "ok", processed: results.length, results, chatbotRetention });
}
