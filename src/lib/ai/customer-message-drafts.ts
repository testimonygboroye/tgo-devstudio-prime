import { AIChatbotConfig } from "@/models/AIChatbot";
import { AIMemory } from "@/models/AIKnowledge";
import SupportSettings from "@/models/SupportSettings";
import { runProviderCompletionWithFallback } from "@/lib/ai/provider-runtime";
import { getApprovedWritingExamples, type LearningRoleTag } from "@/lib/ai/learning-examples";
import { getAIRoleBlueprint } from "@/lib/ai/role-blueprints";

export type CustomerDraftResult = {
  status: "ready" | "disabled" | "failed";
  draft?: string;
  provider?: string;
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  error?: string;
};

function safeError(error: unknown) {
  return (error instanceof Error ? error.message : "AI draft generation failed.")
    .replace(/(?:AIza[0-9A-Za-z_-]{20,}|sk-ant-[A-Za-z0-9_-]{16,}|sk-[A-Za-z0-9_-]{16,})/g, "[redacted]")
    .replace(/(Bearer\s+)[^ ,;]+/gi, "$1[redacted]")
    .slice(0, 500);
}

async function draft(input: {
  role: "Customer Support Specialist" | "Client Success Director" | "People Operations Manager";
  department: string;
  roleTag: LearningRoleTag;
  context: Record<string, unknown>;
  maxOutput: number;
  supportOnly?: boolean;
}): Promise<CustomerDraftResult> {
  const [config, supportSettings, examples] = await Promise.all([
    AIChatbotConfig.findOne({ scope: "admin", enabled: true }).lean(),
    input.supportOnly ? SupportSettings.findOne({ key: "global" }).lean() : Promise.resolve(null),
    getApprovedWritingExamples(input.roleTag, 4).catch(() => []),
  ]);
  if (!config || (input.supportOnly && supportSettings?.aiEnabled === false)) return { status: "disabled" };
  const now = new Date();
  const providerCooldown = await AIMemory.findOne({ title: "TGO AI provider quota cooldown", source: "system:ai-provider-quota", active: true, expiresAt: { $gt: now } }).select("expiresAt").lean();
  if (providerCooldown) return { status: "disabled", error: "AI provider quota cooldown is active until " + new Date(providerCooldown.expiresAt || Date.now()).toISOString() + "." };
  const blueprint = getAIRoleBlueprint(input.role, input.department);
  const system = [
    blueprint.systemInstructions,
    "You are preparing an INTERNAL DRAFT for a human TGO team member. Do not send it, change a record, promise a refund, quote a price, promise a deadline, or claim work is complete.",
    "Be empathetic, accurate, professional and specific. Use only facts supplied in the customer message and conversation. If details are missing, ask a concise clarifying question.",
    "Never request passwords, OTPs, API keys, payment card numbers, CVVs or unnecessary personal data.",
    "Use approved human-written examples only as style references. Improve clarity and correctness; never copy errors or assume examples are current policy.",
    examples.join("\n\n---\n\n"),
    "Return only the customer-facing draft text. No analysis, labels or explanation.",
  ].filter(Boolean).join("\n\n");
  try {
    const completion = await runProviderCompletionWithFallback(
      String(config.providerId),
      config.modelName,
      system,
      JSON.stringify(input.context).slice(0, 12000),
      "admin",
    );
    const text = completion.text.trim().slice(0, input.maxOutput);
    if (!text) throw new Error("The configured provider returned an empty draft.");
    return {
      status: "ready",
      draft: text,
      provider: completion.providerId,
      model: completion.model,
      inputTokens: completion.inputTokens,
      outputTokens: completion.outputTokens,
    };
  } catch (error) {
    const message = safeError(error);
    if (/429|rate.?limit|quota|insufficient_quota/i.test(message)) {
      await AIMemory.findOneAndUpdate(
        { title: "TGO AI provider quota cooldown", source: "system:ai-provider-quota" },
        { $set: { title: "TGO AI provider quota cooldown", content: message.slice(0, 1000), scope: "shared", tags: ["automation-health"], source: "system:ai-provider-quota", active: true, expiresAt: new Date(Date.now() + 6 * 60 * 60000), createdBy: "tgo-platform-automation" } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      ).catch(() => undefined);
    }
    return { status: "failed", error: message };
  }
}

export function generateSupportTicketDraft(input: {
  reference: string;
  subject: string;
  category: string;
  priority: string;
  description: string;
  messages: Array<{ senderType: string; body: string }>;
}) {
  return draft({
    role: "Customer Support Specialist",
    department: "Customer Support",
    roleTag: "customer-support-style",
    supportOnly: true,
    maxOutput: 8000,
    context: { task: "Draft a reply to this new customer support request.", ...input },
  });
}

export function generateClientEnquiryDraft(input: {
  subject: string;
  category: string;
  message: string;
  customerName: string;
}) {
  return draft({
    role: "Client Success Director",
    department: "Client Relations",
    roleTag: "client-enquiry-style",
    maxOutput: 5000,
    context: { task: "Draft the first response to this new client enquiry.", ...input },
  });
}

export function generateContactSubmissionDraft(input: {
  name: string;
  subject: string;
  message: string;
}) {
  const isCareers = input.subject === "careers";
  return draft({
    role: isCareers ? "People Operations Manager" : "Client Success Director",
    department: isCareers ? "People & Culture" : "Client Relations",
    roleTag: isCareers ? "people-operations-style" : "client-enquiry-style",
    maxOutput: 5000,
    context: {
      task: isCareers
        ? "Draft a careful first response to a job applicant's public contact-form message. Do not promise an interview, job, salary or hiring outcome."
        : "Draft the first response to a new public contact-form enquiry. This is an internal draft for a human team member.",
      customerName: input.name,
      subject: input.subject,
      message: input.message,
    },
  });
}
