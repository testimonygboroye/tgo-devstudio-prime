import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { authorizePlatformCron } from "@/lib/platform/cronAuth";
import { AIAgent } from "@/models/AIWorkforce";
import { AIChatbotConfig } from "@/models/AIChatbot";
import { AIMemory } from "@/models/AIKnowledge";
import AIAutomationSchedule from "@/models/AIAutomationSchedule";
import { getAIRoleBlueprint, getAIRolePermissions } from "@/lib/ai/role-blueprints";
import { evaluateAgentReadiness } from "@/lib/ai/agent-readiness";
import { runProviderCompletionWithFallback } from "@/lib/ai/provider-runtime";
import { notifyFounders } from "@/lib/platform/notifications";
import { getAdminBasePath } from "@/lib/adminPath";
import { captureApprovedPlatformActivityLearning } from "@/lib/ai/platform-activity-learning";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 50;

const MARKER_TITLE = "TGO AI workforce provider verification";
const MARKER_SOURCE = "system:ai-workforce-bootstrap";
const APPROVAL_REQUIREMENTS = ["external_communications", "financial_actions", "production_changes", "permission_changes", "legal_or_hr_decisions"];
const READ_ONLY_AUTONOMY_OPERATIONS = new Set(["workforce.directory.read", "workforce.recruitment.read", "governance.contracts.read", "clients.read_summary", "projects.read_summary", "finance.summary.read", "integrations.status.read", "github.repository.read", "github.file.read", "site.routes.health_check"]);
const PERFORMANCE_TARGETS = [
  { metric: "task_completion_rate", target: 90, unit: "percent" },
  { metric: "human_rework_rate", target: 10, unit: "percent_max" },
];

function slug(value: string) {
  return value.normalize("NFKC").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 90);
}


function defaultPlan(agent: { role?: string; department?: string; jobTitle?: string }) {
  const identity = [agent.role, agent.jobTitle, agent.department].filter(Boolean).join(" ").toLowerCase();
  if (/support|customer service|customer success/.test(identity)) return null;
  if (/business development/.test(identity)) return { title: "Daily business development pipeline review", intervalMinutes: 1440, scheduleTime: "09:30", prompt: "Review current lead and enquiry activity in the supplied snapshot. Identify timely follow-ups and propose next actions. Do not contact clients or make commitments." };
  if (/sales|account executive/.test(identity)) return { title: "Daily sales pipeline review", intervalMinutes: 1440, scheduleTime: "09:00", prompt: "Review current lead and enquiry activity in the supplied snapshot. Identify qualified opportunities, stalled follow-ups and next actions. Do not contact clients, quote prices or make commitments." };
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
  // Learn safe, successful human workflow patterns in a low-frequency batch; this uses no AI-provider tokens.
  const activityMarker = await AIMemory.findOne({
    title: "TGO approved platform activity learning cursor",
    source: "system:approved-human-activity-learning",
  }).select("updatedAt").lean();
  const lastActivityLearning = activityMarker?.updatedAt ? new Date(activityMarker.updatedAt).getTime() : 0;
  if (!lastActivityLearning || now.getTime() - lastActivityLearning >= 15 * 60 * 1000) {
    try {
      const learning = await captureApprovedPlatformActivityLearning(now);
      await AIMemory.findOneAndUpdate(
        { title: "TGO approved platform activity learning cursor", source: "system:approved-human-activity-learning" },
        { $set: {
          title: "TGO approved platform activity learning cursor",
          content: JSON.stringify({ processedAt: now.toISOString(), ...learning }),
          scope: "shared",
          tags: ["automation-health"],
          source: "system:approved-human-activity-learning",
          active: true,
          createdBy: "tgo-platform-learning",
        } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );
    } catch (error) {
      console.error("[TGO AI Learning] Platform activity capture failed:", error);
    }
  }
  const agents = await AIAgent.find({ assignedUserId: { $exists: false } }).sort({ department: 1, role: 1 });
  if (!agents.length) return NextResponse.json({ ok: true, status: "no_provisioned_ai_employees", configured: 0, schedulesCreated: 0, message: "Provision the company AI role blueprints first; no employee records were found." });

  const marker = await AIMemory.findOne({ title: MARKER_TITLE, source: MARKER_SOURCE }).lean();
  const markerFresh = Boolean(marker?.expiresAt && marker.expiresAt > now);
  const providerVerified = markerFresh && String(marker?.content || "").startsWith("VERIFIED:");
  if (!providerVerified) {
    const config = await AIChatbotConfig.findOne({ scope: "admin", enabled: true }).lean();
    if (!config) {
      const reason = "The admin AI provider configuration is missing or disabled.";
      await AIMemory.findOneAndUpdate(
        { title: MARKER_TITLE, source: MARKER_SOURCE },
        { $set: { title: MARKER_TITLE, content: "FAILED: " + reason, scope: "shared", tags: ["automation-health"], active: true, source: MARKER_SOURCE, expiresAt: new Date(now.getTime() + 30 * 60000), createdBy: "tgo-platform-automation" } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );
      await notifyFounders({ category: "ai-provider", title: "AI workforce setup is waiting for a provider", body: reason, href: getAdminBasePath() + "/ai-workforce", actionLabel: "Check AI provider", priority: "high", requiresAction: true, dedupeKey: "ai-workforce-bootstrap-provider-missing" }).catch(() => undefined);
      return NextResponse.json({ ok: false, status: "provider_unavailable", reason }, { status: 503 });
    }
    try {
      const test = await runProviderCompletionWithFallback(
        String(config.providerId),
        config.modelName,
        "You are verifying the TGO AI workforce global provider. Reply with the exact text TGO_WORKFORCE_PROVIDER_READY and nothing else.",
        "TGO workforce provider readiness check. Reply exactly: TGO_WORKFORCE_PROVIDER_READY",
        "admin",
      );
      if (test.text.trim() !== "TGO_WORKFORCE_PROVIDER_READY") throw new Error("The provider did not return the expected readiness response.");
      await AIMemory.findOneAndUpdate(
        { title: MARKER_TITLE, source: MARKER_SOURCE },
        { $set: { title: MARKER_TITLE, content: "VERIFIED: " + (test.model || config.modelName) + " via " + (test.providerId || String(config.providerId)), scope: "shared", tags: ["automation-health"], active: true, source: MARKER_SOURCE, expiresAt: new Date(now.getTime() + 24 * 60 * 60000), createdBy: "tgo-platform-automation" } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );
    } catch (error) {
      const reason = (error instanceof Error ? error.message : "The configured provider could not be verified.").slice(0, 500);
      if (/429|rate.?limit|quota|insufficient_quota/i.test(reason)) {
        await AIMemory.findOneAndUpdate(
          { title: "TGO AI provider quota cooldown", source: "system:ai-provider-quota" },
          { $set: { title: "TGO AI provider quota cooldown", content: reason, scope: "shared", tags: ["automation-health"], source: "system:ai-provider-quota", active: true, expiresAt: new Date(now.getTime() + 6 * 60 * 60000), createdBy: "tgo-platform-automation" } },
          { upsert: true, new: true, setDefaultsOnInsert: true },
        ).catch(() => undefined);
      }
      await AIMemory.findOneAndUpdate(
        { title: MARKER_TITLE, source: MARKER_SOURCE },
        { $set: { title: MARKER_TITLE, content: "FAILED: " + reason, scope: "shared", tags: ["automation-health"], active: true, source: MARKER_SOURCE, expiresAt: new Date(now.getTime() + 30 * 60000), createdBy: "tgo-platform-automation" } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );
      await notifyFounders({ category: "ai-provider", title: "AI workforce setup is blocked by provider readiness", body: reason, href: getAdminBasePath() + "/ai-workforce", actionLabel: "Review AI provider", priority: "urgent", requiresAction: true, dedupeKey: "ai-workforce-bootstrap-provider-failed:" + now.toISOString().slice(0, 10) }).catch(() => undefined);
      return NextResponse.json({ ok: false, status: "provider_unavailable", reason }, { status: 503 });
    }
  }

  const config = await AIChatbotConfig.findOne({ scope: "admin", enabled: true }).lean();
  if (!config) return NextResponse.json({ ok: false, status: "provider_unavailable", reason: "Admin AI provider configuration is disabled." }, { status: 503 });

  let configured = 0;
  let activated = 0;
  let schedulesCreated = 0;
  let needsReview = 0;
  for (let index = 0; index < agents.length; index += 1) {
    const agent = agents[index];
    if (agent.operationalStatus === "suspended") { needsReview += 1; continue; }
    const role = String(agent.role || agent.name || "General Operations");
    const department = String(agent.department || "General Operations");
    const blueprint = getAIRoleBlueprint(role, department);
    const permissions = Array.isArray(agent.permissions) && agent.permissions.length ? agent.permissions : getAIRolePermissions(role);
    const toolAllowlist = Array.isArray(agent.toolAllowlist) && agent.toolAllowlist.length ? agent.toolAllowlist : permissions;
    const identityKey = String(agent.memoryConfig?.identityKey || agent.memoryKey || ["tgo-role", slug(department), slug(role), "company"].join(":")).slice(0, 300);
    const memoryConfig = {
      ...(agent.memoryConfig || {}),
      enabled: agent.memoryConfig?.enabled !== false,
      identityKey,
      sharedMemoryScopes: agent.memoryConfig?.sharedMemoryScopes?.length ? agent.memoryConfig.sharedMemoryScopes : ["company-approved", "department-approved"],
      privateMemoryEnabled: agent.memoryConfig?.privateMemoryEnabled !== false,
      retentionDays: agent.memoryConfig?.retentionDays || 365,
    };
    const executionConfig = {
      ...(agent.executionConfig || {}),
      maxConcurrentTasks: Math.max(1, Number(agent.executionConfig?.maxConcurrentTasks || 1)),
      maxRetries: Math.max(1, Number(agent.executionConfig?.maxRetries || 2)),
      timeoutSeconds: Math.max(30, Number(agent.executionConfig?.timeoutSeconds || 120)),
      maxDailyTokens: 5000,
      maxDailySpendNaira: 0,
      scheduleEnabled: true,
    };
    const textOnly = permissions.length === 0 && toolAllowlist.length === 0;
    const reportsToRole = String(agent.reportsToRole || "Founder / Department Leadership");
    const systemInstructions = String(agent.systemInstructions || blueprint.systemInstructions);
    const description = String(agent.description || blueprint.description);
    const responsibilities = agent.responsibilities?.length ? agent.responsibilities : blueprint.responsibilities;
    const deliverables = agent.deliverables?.length ? agent.deliverables : blueprint.deliverables;
    const existingSchedule = await AIAutomationSchedule.findOne({ agentId: agent._id });
    const schedulePlan = defaultPlan({ role, department, jobTitle: String(agent.jobTitle || role) });
    const readiness = evaluateAgentReadiness({
      jobTitle: String(agent.jobTitle || role), department, description, responsibilities, deliverables,
      systemInstructions, permissions, toolAllowlist, reportsToRole, memoryConfig, executionConfig,
      approvalRequirements: agent.approvalRequirements?.length ? agent.approvalRequirements : APPROVAL_REQUIREMENTS,
      performanceTargets: agent.performanceTargets?.length ? agent.performanceTargets : PERFORMANCE_TARGETS,
      modelName: config.modelName, providerVerified: true, textOnly,
    });
    agent.jobTitle = String(agent.jobTitle || role);
    agent.description = description;
    agent.responsibilities = responsibilities;
    agent.deliverables = deliverables;
    agent.reportsToRole = reportsToRole;
    agent.systemInstructions = systemInstructions;
    agent.permissions = permissions;
    agent.toolAllowlist = toolAllowlist;
    agent.memoryKey = identityKey;
    agent.memoryConfig = memoryConfig;
    const scheduleShouldRun = readiness.ready && Boolean(schedulePlan) && (!existingSchedule || existingSchedule.enabled);
    const wasEnabled = Boolean(agent.enabled);
    agent.enabled = readiness.ready;
    agent.disabledAt = readiness.ready ? undefined : (agent.disabledAt || now);
    if (readiness.ready && !wasEnabled) activated += 1;
    executionConfig.scheduleEnabled = scheduleShouldRun;
    agent.executionConfig = executionConfig;
    agent.approvalRequirements = [...new Set([...(agent.approvalRequirements || []), ...APPROVAL_REQUIREMENTS])];
    agent.performanceTargets = agent.performanceTargets?.length ? agent.performanceTargets : PERFORMANCE_TARGETS;
    agent.providerId = config.providerId;
    agent.modelName = config.modelName;
    const boundedReadOnlyRole = permissions.length > 0 && permissions.every((permission: string) => READ_ONLY_AUTONOMY_OPERATIONS.has(permission));
    agent.autonomyLevel = agent.autonomyLevel || (textOnly ? "draft_only" : boundedReadOnlyRole ? "bounded" : "approved_tasks");
    // Keep sensitive actions approval-gated even when an older employee record had weaker flags.
    agent.requiresApproval = true;
    agent.requiresHumanReview = true;
    agent.operationalStatus = readiness.status;
    agent.lastReadinessIssues = readiness.issues;
    const recentlyChecked = Boolean(agent.lastReadinessCheckAt && now.getTime() - new Date(agent.lastReadinessCheckAt).getTime() < 30 * 60000);
    const alreadyConfigured = Boolean(
      existingSchedule &&
      agent.enabled &&
      readiness.ready &&
      agent.operationalStatus === "ready" &&
      agent.jobTitle &&
      agent.responsibilities?.length &&
      agent.deliverables?.length &&
      agent.memoryConfig?.enabled &&
      agent.memoryConfig?.identityKey &&
      agent.executionConfig?.maxDailyTokens &&
      String(agent.providerId) === String(config.providerId) &&
      agent.modelName === config.modelName &&
      Boolean(agent.executionConfig?.scheduleEnabled) === Boolean(existingSchedule.enabled)
    );
    if (alreadyConfigured) continue;
    if (!readiness.ready && recentlyChecked && agent.operationalStatus === readiness.status) {
      needsReview += 1;
      if (existingSchedule?.enabled) {
        existingSchedule.enabled = false;
        await existingSchedule.save();
      }
      executionConfig.scheduleEnabled = false;
      agent.executionConfig = executionConfig;
      agent.lastReadinessCheckAt = now;
      await agent.save();
      continue;
    }
    agent.lastReadinessCheckAt = now;
    await agent.save();
    if (!readiness.ready) {
      needsReview += 1;
      if (existingSchedule?.enabled) { existingSchedule.enabled = false; await existingSchedule.save(); }
      continue;
    }

    if (!schedulePlan) {
      if (existingSchedule?.enabled) { existingSchedule.enabled = false; await existingSchedule.save(); }
      continue;
    }

    if (!existingSchedule) {
      await AIAutomationSchedule.findOneAndUpdate(
        { agentId: agent._id },
        { $setOnInsert: {
          agentId: agent._id,
          createdBy: String(agent.createdBy || "tgo-platform-automation"),
          title: schedulePlan.title,
          prompt: schedulePlan.prompt,
          intervalMinutes: schedulePlan.intervalMinutes,
          scheduleTime: schedulePlan.scheduleTime,
          timezone: "Africa/Lagos",
          enabled: true,
          nextRunAt: new Date(now.getTime() + (index % 3) * 5 * 60000), // Run one baseline review immediately; subsequent runs follow the fixed Lagos schedule.
        } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );
      schedulesCreated += 1;
      configured += 1;
    }
  }

  if (activated > 0 || configured > 0 || needsReview > 0) {
    await notifyFounders({
      category: "ai-workforce",
      title: "AI workforce automation setup completed",
      body: activated + " AI employees activated after live provider and role-readiness checks; " + configured + " role-specific schedules created; " + needsReview + " require readiness review. Customer support and enquiry drafts remain event-triggered.",
      href: getAdminBasePath() + "/ai-workforce",
      actionLabel: "Review AI workforce",
      priority: needsReview ? "high" : "normal",
      requiresAction: needsReview > 0,
      dedupeKey: "ai-workforce-bootstrap-complete",
    }).catch(() => undefined);
  }
  const totalSchedules = await AIAutomationSchedule.countDocuments({ enabled: true });
  return NextResponse.json({ ok: true, status: needsReview ? "partially_ready" : "ready", agentsSeen: agents.length, activated, schedulesCreated, configured, needsReview, enabledSchedules: totalSchedules, provider: config.modelName });
}
