import { createHash } from "node:crypto";
import PlatformAuditEvent from "@/models/PlatformAuditEvent";
import { AIAgent } from "@/models/AIWorkforce";
import { AIMemory } from "@/models/AIKnowledge";
import { sanitizeLearningExample, isHighQualityLearningExample } from "@/lib/ai/learning-quality";

export type ActivityLearningRoleTag =
  | "customer-support-style"
  | "client-enquiry-style"
  | "sales-style"
  | "project-management-style"
  | "marketing-style"
  | "quality-assurance-style"
  | "finance-operations-style"
  | "people-operations-style"
  | "business-intelligence-style";

const EXCLUDED_ACTIONS = /delete|remove|revoke|suspend|disable|permission|credential|password|refund|payout|transfer|bank|salary|termination|disciplin|legal|contract|publish|external|payment|settlement|tax|approve|security/i;
const CHECKPOINT_TITLE = "TGO platform activity learning checkpoint";
const CHECKPOINT_SOURCE = "system:platform-activity-learning-checkpoint";

function roleForTag(roleTag: ActivityLearningRoleTag) {
  const roles: Record<ActivityLearningRoleTag, { role: string; department: string }> = {
    "customer-support-style": { role: "Customer Support Specialist", department: "Customer Support" },
    "client-enquiry-style": { role: "Client Success Director", department: "Client Relations" },
    "sales-style": { role: "Sales Director", department: "Sales & Growth" },
    "project-management-style": { role: "Project Operations Manager", department: "Project Delivery" },
    "marketing-style": { role: "Marketing Director", department: "Marketing & Communications" },
    "quality-assurance-style": { role: "Quality Assurance Lead", department: "Quality Assurance" },
    "finance-operations-style": { role: "Finance Manager", department: "Finance & Administration" },
    "people-operations-style": { role: "People Operations Manager", department: "People & Culture" },
    "business-intelligence-style": { role: "Intelligence Analyst", department: "Research & Intelligence" },
  };
  return roles[roleTag];
}

function buildAgentMemoryKey(agent: { role?: unknown; department?: unknown; assignedUserId?: unknown; memoryKey?: unknown }) {
  if (agent.memoryKey) return String(agent.memoryKey);
  const normalise = (value: unknown) => String(value || "").normalize("NFKC").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 90);
  return ["tgo-role", normalise(agent.department || "operations"), normalise(agent.role || "general-assistant"), String(agent.assignedUserId || "company")].join(":").slice(0, 300);
}

export function classifyPlatformActivity(moduleName: string, action: string): ActivityLearningRoleTag | null {
  const key = (moduleName + " " + action).toLowerCase();
  if (/support|ticket/.test(key)) return "customer-support-style";
  // The Sales module can legitimately use "lead" in its action names;
  // classify by its explicit module first, before the generic lead matcher.
  if (/sales|business.?development/.test(key)) return "sales-style";
  if (/client.?enquir|enquir|lead|contact/.test(key)) return "client-enquiry-style";
  if (/project|delivery|task/.test(key)) return "project-management-style";
  if (/marketing|content|campaign/.test(key)) return "marketing-style";
  if (/finance|invoice|expense|accounting/.test(key)) return "finance-operations-style";
  if (/workforce|people|recruit|hr/.test(key)) return "people-operations-style";
  if (/analytics|intelligence|report/.test(key)) return "business-intelligence-style";
  if (/quality|qa|website|site|operations|security/.test(key)) return "quality-assurance-style";
  return null;
}

export function isEligiblePlatformActivity(moduleName: string, action: string) {
  return Boolean(classifyPlatformActivity(moduleName, action)) && !EXCLUDED_ACTIONS.test(moduleName + " " + action);
}

export function buildPlatformActivityLearningText(input: { module: string; action: string; targetType?: string }) {
  const target = input.targetType ? "record type " + input.targetType : "a platform record";
  return sanitizeLearningExample(
    "Approved TGO workflow pattern: an authorised human team member successfully completed the " +
    input.action + " action in the " + input.module + " area of the admin platform. " +
    "The successful action concerned " + target + ". Treat this as evidence of an established workflow pattern, " +
    "not as permission to repeat the action or bypass approvals. Follow the current role permissions and approval rules."
  );
}

function readCheckpoint(content: string | undefined, now: Date) {
  try {
    const parsed = JSON.parse(String(content || "{}")) as { createdAt?: string; id?: string };
    const createdAt = parsed.createdAt ? new Date(parsed.createdAt) : new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    return { createdAt: Number.isNaN(createdAt.getTime()) ? new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) : createdAt, id: String(parsed.id || "") };
  } catch {
    return { createdAt: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000), id: "" };
  }
}

/**
 * Incrementally learns generic workflow patterns from successful human audit
 * events. It stores role-scoped memories only; no actor IDs, target IDs,
 * customer details, message bodies or raw metadata are retained.
 */
export async function captureApprovedPlatformActivityLearning(now = new Date()) {
  const checkpoint = await AIMemory.findOne({ title: CHECKPOINT_TITLE, source: CHECKPOINT_SOURCE }).select("content").lean();
  const cursor = readCheckpoint(checkpoint?.content, now);
  const events = await PlatformAuditEvent.find({
    actorType: "human",
    outcome: "success",
    $or: [
      { createdAt: { $gt: cursor.createdAt } },
      ...(cursor.id ? [{ createdAt: cursor.createdAt, _id: { $gt: cursor.id } }] : []),
    ],
  }).sort({ createdAt: 1, _id: 1 }).limit(250).select("_id module action targetType createdAt").lean();

  const roleAgents = new Map<ActivityLearningRoleTag, Array<{ _id: unknown; role?: unknown; department?: unknown; memoryKey?: unknown; assignedUserId?: unknown }>>();
  const records: Array<Record<string, unknown>> = [];
  let skipped = 0;
  for (const event of events) {
    const moduleName = String(event.module || "").slice(0, 100);
    const action = String(event.action || "").slice(0, 160);
    const roleTag = moduleName && action && isEligiblePlatformActivity(moduleName, action) ? classifyPlatformActivity(moduleName, action) : null;
    if (!roleTag) { skipped += 1; continue; }
    const content = buildPlatformActivityLearningText({ module: moduleName, action, targetType: String(event.targetType || "").slice(0, 100) });
    if (!isHighQualityLearningExample(content)) { skipped += 1; continue; }
    if (!roleAgents.has(roleTag)) {
      const role = roleForTag(roleTag);
      const agents = await AIAgent.find({ role: role.role, department: role.department, assignedUserId: { $exists: false }, "memoryConfig.enabled": { $ne: false } }).select("_id role department memoryKey assignedUserId").lean();
      roleAgents.set(roleTag, agents);
    }
    const agents = roleAgents.get(roleTag) || [];
    if (!agents.length) { skipped += 1; continue; }
    const fingerprint = createHash("sha256").update(roleTag + "\n" + moduleName + "\n" + action + "\n" + String(event.targetType || "")).digest("hex");
    const title = "Approved workflow pattern " + fingerprint.slice(0, 24);
    for (const agent of agents) {
      records.push({
        title,
        content,
        scope: "agent",
        agentId: agent._id,
        agentMemoryKey: buildAgentMemoryKey(agent),
        tags: ["company-approved", roleTag, "workflow-pattern"],
        source: "approved-human-activity-pattern",
        active: true,
        createdBy: "tgo-platform-learning",
      });
    }
  }

  if (records.length) {
    const titles = [...new Set(records.map((record) => String(record.title)))];
    const existing = await AIMemory.find({ source: "approved-human-activity-pattern", scope: "agent", title: { $in: titles } }).select("title agentId").lean();
    const existingKeys = new Set(existing.map((record) => String(record.title) + ":" + String(record.agentId)));
    const fresh = records.filter((record) => !existingKeys.has(String(record.title) + ":" + String(record.agentId)));
    if (fresh.length) {
      try { await AIMemory.insertMany(fresh, { ordered: false }); }
      catch (error) {
        const details = error as { code?: number; writeErrors?: Array<{ code?: number }> };
        const onlyDuplicateKeys = details.code === 11000 || Boolean(details.writeErrors?.length && details.writeErrors.every((item) => item.code === 11000));
        if (!onlyDuplicateKeys) throw error;
      }
    }
  }

  const last = events[events.length - 1];
  const nextCheckpoint = last
    ? { createdAt: new Date(last.createdAt).toISOString(), id: String(last._id) }
    : { createdAt: now.toISOString(), id: "" };
  await AIMemory.findOneAndUpdate(
    { title: CHECKPOINT_TITLE, source: CHECKPOINT_SOURCE },
    { $set: { title: CHECKPOINT_TITLE, content: JSON.stringify(nextCheckpoint), scope: "shared", tags: ["automation-health"], source: CHECKPOINT_SOURCE, active: true, createdBy: "tgo-platform-learning" } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

  return { eventsReviewed: events.length, patternsStored: records.length, skipped, checkpoint: nextCheckpoint.createdAt };
}
