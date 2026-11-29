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


function intervalForRole(role: string) {
  const monitorRoles = new Set([
    "SEO Specialist", "Quality Assurance Lead", "Security & Compliance Officer",
    "DevOps Architect", "Cloud Engineer", "Website Operations Lead", "Web Operations Specialist",
    "Platform Operations Lead", "Platform QA Specialist", "Public Experience QA Specialist",
    "Client Portal QA Specialist", "QA Engineer", "Privacy & Risk Analyst",
  ]);
  const dailyRoles = new Set([
    "Chief Executive Officer", "Chief of Staff", "Founder AI Executive Partner",
    "Chief Technology Officer", "Business Operations Manager", "Project Operations Manager",
    "Project Manager", "Delivery Coordinator", "Client Success Director", "Client Onboarding Specialist",
    "Account Manager", "Customer Support Lead", "Sales Director", "Business Development Manager",
    "Finance Manager", "Marketing Director", "People Operations Manager", "Legal & Governance Manager",
    "Research Lead",
  ]);
  if (monitorRoles.has(role)) return 720;
  if (dailyRoles.has(role)) return 1440;
  return 10080;
}

function promptForRole(role: string, department: string, responsibilities: string[]) {
  return [
    "Perform your recurring " + role + " operational review for the " + department + " department.",
    "Review only the verified platform evidence supplied with this run and your approved role memory.",
    "Prioritise concrete work that improves TGO operations. Separate verified findings, assumptions, recommendations and blockers.",
    "For each finding, state impact, evidence, recommended next action, and whether the action is within your explicit permissions.",
    "Prepare drafts and proposed changes only. Do not send external messages, publish content, spend money, approve finance, change permissions, make legal or HR decisions, modify production data or deploy code.",
    "If evidence is unavailable, say so clearly and do not invent activity or results.",
    "Role responsibilities: " + responsibilities.slice(0, 12).join("; "),
  ].join("\n\n");
}

export async function GET(request: NextRequest) {
  if (!(await authorizePlatformCron(request))) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  await connectToDatabase();
  const now = new Date();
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
    const permissions = Array.isArray(agent.permissions) ? agent.permissions : getAIRolePermissions(role);
    const toolAllowlist = Array.isArray(agent.toolAllowlist) && agent.toolAllowlist.length ? agent.toolAllowlist : permissions;
    const identityKey = String(agent.memoryConfig?.identityKey || agent.memoryKey || ["tgo-role", slug(department), slug(role), "company"].join(":")).slice(0, 300);
    const memoryConfig = {
      ...(agent.memoryConfig || {}),
      enabled: true,
      identityKey,
      sharedMemoryScopes: agent.memoryConfig?.sharedMemoryScopes?.length ? agent.memoryConfig.sharedMemoryScopes : ["company-approved", "department-approved"],
      privateMemoryEnabled: true,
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
    const scheduleShouldRun = readiness.ready && (!existingSchedule || existingSchedule.enabled);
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

    if (!existingSchedule) {
      const intervalMinutes = intervalForRole(role);
      const schedulePrompt = promptForRole(role, department, responsibilities);
      await AIAutomationSchedule.findOneAndUpdate(
        { agentId: agent._id },
        { $setOnInsert: {
          agentId: agent._id,
          createdBy: String(agent.createdBy || "tgo-platform-automation"),
          title: role + " — scheduled operational review",
          prompt: schedulePrompt,
          intervalMinutes,
          enabled: true,
          nextRunAt: new Date(now.getTime() + 15 * 60000 + index * 5 * 60000),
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
      body: activated + " AI employees activated after live provider and role-readiness checks; " + configured + " employee profiles configured; " + needsReview + " require readiness review. Role-specific schedules are created by the scheduler on its next five-minute tick. Customer support and enquiry drafts remain event-triggered.",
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
