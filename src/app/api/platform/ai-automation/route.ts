import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { getServerSession } from "@/lib/auth/serverSession";
import { connectToDatabase } from "@/lib/db";
import { AIAgent } from "@/models/AIWorkforce";
import AIAutomationSchedule from "@/models/AIAutomationSchedule";
import AIAutomationControl from "@/models/AIAutomationControl";
import { runProviderCompletionWithFallback } from "@/lib/ai/provider-runtime";
import { evaluateAgentReadiness } from "@/lib/ai/agent-readiness";
import { calculateNextAutomationRun, getRecurrenceMinutes, type RecurrenceUnit } from "@/lib/platform/automationSchedule";

export const dynamic = "force-dynamic";

async function founder() {
  const session = await getServerSession();
  if (!session) return { session: null, response: NextResponse.json({ error: "Authentication required." }, { status: 401 }) };
  if (!session.role?.isFounderRole) return { session: null, response: NextResponse.json({ error: "Founder access required." }, { status: 403 }) };
  return { session, response: null };
}

export async function GET() {
  const auth = await founder();
  if (auth.response) return auth.response;
  await connectToDatabase();
  const [agents, schedules, control] = await Promise.all([
    AIAgent.find({}).select("name role department enabled operationalStatus providerId modelName executionConfig.scheduleEnabled lastReadinessIssues").sort({ department: 1, name: 1 }).lean(),
    AIAutomationSchedule.find({}).sort({ createdAt: -1 }).lean(),
    AIAutomationControl.findOne({ key: "global" }).lean(),
  ]);
  return NextResponse.json({
    controls: { automationEnabled: control?.automationEnabled !== false, reportingEnabled: control?.reportingEnabled !== false, schedulerEnabled: control?.schedulerEnabled !== false },
    agents: agents.map((agent) => ({
      id: String(agent._id), name: agent.name, role: agent.role, department: agent.department,
      enabled: agent.enabled, operationalStatus: agent.operationalStatus,
      providerId: agent.providerId ? String(agent.providerId) : "", modelName: agent.modelName || "",
      scheduleEnabled: Boolean(agent.executionConfig?.scheduleEnabled),
      readinessIssues: agent.lastReadinessIssues || [],
    })),
    schedules: schedules.map((schedule) => ({
      id: String(schedule._id), agentId: String(schedule.agentId), title: schedule.title, prompt: schedule.prompt,
      intervalMinutes: schedule.intervalMinutes, recurrenceUnit: schedule.recurrenceUnit || (schedule.intervalMinutes % 43200 === 0 ? "months" : schedule.intervalMinutes % 10080 === 0 ? "weeks" : schedule.intervalMinutes % 1440 === 0 ? "days" : schedule.intervalMinutes % 60 === 0 ? "hours" : "minutes"), recurrenceInterval: schedule.recurrenceInterval || (schedule.intervalMinutes % 43200 === 0 ? schedule.intervalMinutes / 43200 : schedule.intervalMinutes % 10080 === 0 ? schedule.intervalMinutes / 10080 : schedule.intervalMinutes % 1440 === 0 ? schedule.intervalMinutes / 1440 : schedule.intervalMinutes % 60 === 0 ? schedule.intervalMinutes / 60 : schedule.intervalMinutes), reportingEnabled: schedule.reportingEnabled !== false, scheduleTime: schedule.scheduleTime || "", timezone: schedule.timezone || "Africa/Lagos", enabled: schedule.enabled,
      nextRunAt: schedule.nextRunAt?.toISOString(), lastRunAt: schedule.lastRunAt?.toISOString() || null,
      lastTaskId: schedule.lastTaskId ? String(schedule.lastTaskId) : null, lastError: schedule.lastError || "",
    })),
  }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
}

export async function POST(request: NextRequest) {
  const auth = await founder();
  if (auth.response || !auth.session) return auth.response || NextResponse.json({ error: "Authentication required." }, { status: 401 });
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  await connectToDatabase();
  const action = String(body.action || "save");
  if (action === "configure-all-ready-employees") {
    const control = await AIAutomationControl.findOne({ key: "global" }).lean();
    const automationEnabled = control?.automationEnabled !== false;
    const reportingEnabled = control?.reportingEnabled !== false;
    const readyAgents = await AIAgent.find({ enabled: true, operationalStatus: "ready" })
      .select("_id name role department jobTitle description responsibilities deliverables permissions")
      .lean();
    let created = 0;
    let existing = 0;
    const skipped = await AIAgent.countDocuments({ $or: [{ enabled: false }, { operationalStatus: { $ne: "ready" } }] });
    const now = new Date();
    let skippedEventDriven = 0;
    for (const agent of readyAgents) {
      // Customer support and customer-success employees are deliberately event-driven:
      // inbound messages trigger their work continuously, so they should not receive duplicate daily review jobs.
      if (/support|customer service|customer success|client success|community management/i.test([agent.role, agent.department, agent.jobTitle || ""].join(" "))) {
        skippedEventDriven++;
        continue;
      }
      const prior = await AIAutomationSchedule.findOne({ agentId: agent._id }).select("_id").lean();
      if (prior) { existing++; continue; }
      const duties = [
        agent.jobTitle ? "Job title: " + agent.jobTitle : "",
        agent.role ? "Role: " + agent.role : "",
        agent.department ? "Department: " + agent.department : "",
        agent.description ? "Role description: " + agent.description : "",
        agent.responsibilities?.length ? "Responsibilities:\n- " + agent.responsibilities.join("\n- ") : "",
        agent.deliverables?.length ? "Expected deliverables:\n- " + agent.deliverables.join("\n- ") : "",
        agent.permissions?.length ? "Permitted evidence scopes (use only these): " + agent.permissions.join(", ") : "No additional platform evidence scopes are assigned.",
      ].filter(Boolean).join("\n\n");
      const prompt = [
        "Prepare this employee's daily role-specific operational review for TGO DevStudio Prime.",
        duties,
        "Use only platform evidence explicitly made available to your permission scopes. Do not guess, fabricate metrics, claim actions were completed, or expose personal/client secrets.",
        "Report: (1) work/status evidenced since the previous report, (2) current findings and measurable changes where available, (3) risks, blockers and overdue items, (4) recommended next steps, and (5) decisions requiring founder approval.",
        "This is a read-only reporting assignment. Do not send or publish messages, contact customers, spend money, modify records, change permissions, make legal/HR decisions, or deploy software. Escalate such work for human approval."
      ].filter(Boolean).join("\n\n").slice(0, 12000);
      const recurrence = { recurrenceUnit: "days" as const, recurrenceInterval: 1, scheduleTime: "08:00", timezone: "Africa/Lagos" };
      await AIAutomationSchedule.create({
        agentId: agent._id,
        createdBy: String(auth.session.user._id),
        title: "Daily " + (agent.jobTitle || agent.role || "employee") + " operational report",
        prompt,
        intervalMinutes: 1440,
        recurrenceUnit: "days",
        recurrenceInterval: 1,
        scheduleTime: "08:00",
        timezone: "Africa/Lagos",
        enabled: automationEnabled,
        reportingEnabled,
        nextRunAt: calculateNextAutomationRun(recurrence, now),
      });
      await AIAgent.updateOne({ _id: agent._id }, { $set: { "executionConfig.scheduleEnabled": automationEnabled } });
      created++;
    }
    return NextResponse.json({ success: true, created, existing, skippedNotReady: skipped, skippedEventDriven, readyEmployees: readyAgents.length, automationEnabled, reportingEnabled, defaultSchedule: "Daily at 08:00 Africa/Lagos. Individual schedules remain editable." });
  }
  if (action === "scheduler-enabled") {
    if (typeof body.enabled !== "boolean") return NextResponse.json({ error: "An enabled boolean is required." }, { status: 400 });
    await AIAutomationControl.findOneAndUpdate({ key: "global" }, { $set: { schedulerEnabled: body.enabled }, $setOnInsert: { key: "global" } }, { upsert: true, new: true, setDefaultsOnInsert: true });
    return NextResponse.json({ success: true, schedulerEnabled: body.enabled });
  }
  if (action === "bulk-automation" || action === "bulk-reporting") {
    if (typeof body.enabled !== "boolean") return NextResponse.json({ error: "An enabled boolean is required." }, { status: 400 });
    const field = action === "bulk-automation" ? "automationEnabled" : "reportingEnabled";
    await AIAutomationControl.findOneAndUpdate({ key: "global" }, { $set: { [field]: body.enabled }, $setOnInsert: { key: "global" } }, { upsert: true, new: true, setDefaultsOnInsert: true });
    if (action === "bulk-automation") {
      await AIAutomationSchedule.updateMany({}, { $set: { enabled: body.enabled } });
      await AIAgent.updateMany({}, { $set: { "executionConfig.scheduleEnabled": body.enabled } });
    }
    return NextResponse.json({ success: true, [field]: body.enabled, schedulesUpdated: action === "bulk-automation" ? await AIAutomationSchedule.countDocuments({}) : undefined });
  }
  if (action === "set-reporting") {
    if (typeof body.scheduleId !== "string" || !Types.ObjectId.isValid(body.scheduleId) || typeof body.enabled !== "boolean") return NextResponse.json({ error: "A valid schedule ID and enabled boolean are required." }, { status: 400 });
    const schedule = await AIAutomationSchedule.findByIdAndUpdate(body.scheduleId, { $set: { reportingEnabled: body.enabled } }, { new: true });
    if (!schedule) return NextResponse.json({ error: "Schedule not found." }, { status: 404 });
    return NextResponse.json({ success: true, scheduleId: String(schedule._id), reportingEnabled: schedule.reportingEnabled });
  }
  if (action === "verify-agent") {
    const agentId = String(body.agentId || "");
    if (!Types.ObjectId.isValid(agentId)) return NextResponse.json({ error: "A valid AI employee is required." }, { status: 400 });
    const agent = await AIAgent.findById(agentId);
    if (!agent) return NextResponse.json({ error: "AI employee not found." }, { status: 404 });
    // The TGO-wide router selects a live model; no per-agent provider/model pin is required.
    try {
      const completion = await runProviderCompletionWithFallback(
        "",
        "",
        "You are performing a provider connectivity verification for a TGO AI employee. Reply with the exact text TGO_EMPLOYEE_PROVIDER_TEST_OK and nothing else.",
        "TGO employee live provider verification. Reply exactly: TGO_EMPLOYEE_PROVIDER_TEST_OK",
        "admin"
      );
      if (!completion.text.trim()) throw new Error("The global AI router returned an empty response.");
      const readiness = evaluateAgentReadiness({
        jobTitle: agent.jobTitle, department: agent.department, description: agent.description,
        responsibilities: agent.responsibilities, deliverables: agent.deliverables,
        systemInstructions: agent.systemInstructions, permissions: agent.permissions,
        toolAllowlist: agent.toolAllowlist, reportsToRole: agent.reportsToRole,
        reportsToAgentId: agent.reportsToAgentId, memoryConfig: agent.memoryConfig,
        executionConfig: agent.executionConfig, approvalRequirements: agent.approvalRequirements,
        performanceTargets: agent.performanceTargets, modelName: agent.modelName, providerVerified: true,
      });
      agent.lastReadinessCheckAt = new Date();
      agent.operationalStatus = readiness.status;
      agent.lastReadinessIssues = readiness.issues;
      await agent.save();
      return NextResponse.json({ success: true, providerVerified: true, status: agent.operationalStatus, issues: agent.lastReadinessIssues, model: completion.model || agent.modelName });
    } catch (error) {
      const message = (error instanceof Error ? error.message : "Provider verification failed.").slice(0, 1000);
      agent.lastReadinessCheckAt = new Date();
      agent.operationalStatus = "needs_review";
      agent.lastReadinessIssues = [...(agent.lastReadinessIssues || []).filter((issue) => !issue.toLowerCase().includes("provider")), "Live provider verification failed: " + message];
      await agent.save();
      return NextResponse.json({ success: false, providerVerified: false, status: agent.operationalStatus, issues: agent.lastReadinessIssues, error: message }, { status: 409 });
    }
  }
  if (action === "disable") {
    if (typeof body.scheduleId !== "string" || !Types.ObjectId.isValid(body.scheduleId)) return NextResponse.json({ error: "A valid schedule ID is required." }, { status: 400 });
    const schedule = await AIAutomationSchedule.findByIdAndUpdate(body.scheduleId, { $set: { enabled: false } }, { new: true });
    if (!schedule) return NextResponse.json({ error: "Schedule not found." }, { status: 404 });
    await AIAgent.updateOne({ _id: schedule.agentId }, { $set: { "executionConfig.scheduleEnabled": false } });
    return NextResponse.json({ success: true, scheduleId: String(schedule._id), enabled: false });
  }
  if (action === "enable") {
    if (typeof body.scheduleId !== "string" || !Types.ObjectId.isValid(body.scheduleId)) return NextResponse.json({ error: "A valid schedule ID is required." }, { status: 400 });
    const schedule = await AIAutomationSchedule.findById(body.scheduleId);
    if (!schedule) return NextResponse.json({ error: "Schedule not found." }, { status: 404 });
    const agent = await AIAgent.findById(schedule.agentId);
    if (!agent || !agent.enabled || agent.operationalStatus !== "ready") return NextResponse.json({ error: "This employee is not operationally ready. Resolve the readiness issues before enabling automation." }, { status: 409 });
    schedule.enabled = true; schedule.nextRunAt = calculateNextAutomationRun(schedule, new Date()); schedule.lastError = ""; await schedule.save();
    agent.executionConfig.scheduleEnabled = true; await agent.save();
    return NextResponse.json({ success: true, scheduleId: String(schedule._id), enabled: true });
  }

  const agentId = String(body.agentId || "");
  const title = String(body.title || "").trim();
  const prompt = String(body.prompt || "").trim();
  const recurrenceUnit = String(body.recurrenceUnit || "minutes") as RecurrenceUnit;
  const recurrenceInterval = Number(body.recurrenceInterval ?? body.intervalMinutes ?? 1440);
  const scheduleTime = typeof body.scheduleTime === "string" && body.scheduleTime ? body.scheduleTime : undefined;
  const timezone = String(body.timezone || "Africa/Lagos").trim();
  const allowedUnits: RecurrenceUnit[] = ["seconds", "minutes", "hours", "days", "weeks", "months", "years"];
  const maxByUnit: Record<RecurrenceUnit, number> = { seconds: 86400, minutes: 525600, hours: 8760, days: 3650, weeks: 520, months: 120, years: 100 };
  const minByUnit: Record<RecurrenceUnit, number> = { seconds: 1, minutes: 1, hours: 1, days: 1, weeks: 1, months: 1, years: 1 };
  if (!Types.ObjectId.isValid(agentId)) return NextResponse.json({ error: "Select a valid AI employee." }, { status: 400 });
  if (title.length < 3 || title.length > 180) return NextResponse.json({ error: "Task title must be between 3 and 180 characters." }, { status: 400 });
  if (prompt.length < 20 || prompt.length > 12000) return NextResponse.json({ error: "Task instructions must be between 20 and 12,000 characters." }, { status: 400 });
  if (!allowedUnits.includes(recurrenceUnit) || !Number.isInteger(recurrenceInterval) || recurrenceInterval < minByUnit[recurrenceUnit] || recurrenceInterval > maxByUnit[recurrenceUnit]) return NextResponse.json({ error: "Choose a valid repeat interval." }, { status: 400 });
  if (scheduleTime && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(scheduleTime)) return NextResponse.json({ error: "Choose a valid schedule time (HH:MM)." }, { status: 400 });
  let nextRunAt: Date, intervalMinutes: number;
  try { intervalMinutes = getRecurrenceMinutes({ recurrenceUnit, recurrenceInterval }); nextRunAt = calculateNextAutomationRun({ recurrenceUnit, recurrenceInterval, scheduleTime, timezone }, new Date()); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid schedule settings." }, { status: 400 }); }
  const agent = await AIAgent.findById(agentId);
  if (!agent) return NextResponse.json({ error: "AI employee not found." }, { status: 404 });
  if (!agent.enabled || agent.operationalStatus !== "ready") return NextResponse.json({ error: "This employee must be enabled and marked operationally ready before recurring automation can be configured." }, { status: 409 });
  const schedule = await AIAutomationSchedule.findOneAndUpdate(
    { agentId: agent._id },
    { $set: { createdBy: String(auth.session.user._id), title, prompt, intervalMinutes, recurrenceUnit, recurrenceInterval, scheduleTime, timezone, enabled: true, nextRunAt, lastError: "" }, $setOnInsert: { agentId: agent._id } },
    { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true }
  );
  agent.executionConfig.scheduleEnabled = true;
  await agent.save();
  return NextResponse.json({ success: true, scheduleId: String(schedule._id), nextRunAt: schedule.nextRunAt.toISOString() });
}
