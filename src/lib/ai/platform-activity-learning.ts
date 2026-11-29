import { createHash } from "node:crypto";
import PlatformAuditEvent from "@/models/PlatformAuditEvent";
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

export function classifyPlatformActivity(moduleName: string, action: string): ActivityLearningRoleTag | null {
  const key = (moduleName + " " + action).toLowerCase();
  if (/support|ticket/.test(key)) return "customer-support-style";
  if (/client.?enquir|enquir|lead/.test(key)) return "client-enquiry-style";
  if (/sales|business.?development/.test(key)) return "sales-style";
  if (/project|delivery|task/.test(key)) return "project-management-style";
  if (/marketing|content|campaign/.test(key)) return "marketing-style";
  if (/finance|invoice|expense|accounting/.test(key)) return "finance-operations-style";
  if (/workforce|people|recruit|hr/.test(key)) return "people-operations-style";
  if (/analytics|intelligence|report/.test(key)) return "business-intelligence-style";
  if (/quality|qa|website|site|operations|security/.test(key)) return "quality-assurance-style";
  return null;
}

export function isEligiblePlatformActivity(moduleName: string, action: string) {\n  return Boolean(classifyPlatformActivity(moduleName, action)) && !EXCLUDED_ACTIONS.test(moduleName + " " + action);\n}\n\nexport function buildPlatformActivityLearningText(input: { module: string; action: string; targetType?: string }) {
  const target = input.targetType ? "record type " + input.targetType : "a platform record";
  return sanitizeLearningExample(
    "Approved TGO workflow pattern: an authorised human team member successfully completed the " +
    input.action + " action in the " + input.module + " area of the admin platform. " +
    "The successful action concerned " + target + ". Treat this as evidence of an established workflow pattern, " +
    "not as permission to repeat the action or bypass approvals. Follow the current role permissions and approval rules."
  );
}

/**
 * Learn only from successful, non-destructive human admin activity.
 * No actor identifiers, target IDs, message bodies, customer details or raw metadata are stored.
 */
export async function captureApprovedPlatformActivityLearning(now = new Date()) {
  const since = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const events = await PlatformAuditEvent.find({
    actorType: "human",
    outcome: "success",
    createdAt: { $gte: since },
  }).sort({ createdAt: -1 }).limit(150).select("module action targetType").lean();

  let stored = 0;
  let skipped = 0;
  for (const event of events) {
    const moduleName = String(event.module || "").slice(0, 100);
    const action = String(event.action || "").slice(0, 160);
    if (!moduleName || !action || !isEligiblePlatformActivity(moduleName, action)) {
      skipped += 1;
      continue;
    }
    const roleTag = classifyPlatformActivity(moduleName, action);
    if (!roleTag) {
      skipped += 1;
      continue;
    }
    const content = buildPlatformActivityLearningText({ module: moduleName, action, targetType: String(event.targetType || "").slice(0, 100) });
    if (!isHighQualityLearningExample(content)) {
      skipped += 1;
      continue;
    }
    const fingerprint = createHash("sha256").update(roleTag + "\n" + moduleName + "\n" + action + "\n" + String(event.targetType || "")).digest("hex");
    const title = "Approved workflow pattern " + fingerprint.slice(0, 24);
    await AIMemory.findOneAndUpdate(
      { title, source: "approved-human-activity-pattern" },
      { $set: {
        title,
        content,
        scope: "shared",
        tags: ["company-approved", roleTag, "workflow-pattern"],
        source: "approved-human-activity-pattern",
        active: true,
        createdBy: "tgo-platform-learning",
      } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    stored += 1;
  }
  return { eventsReviewed: events.length, patternsStored: stored, skipped };
}
