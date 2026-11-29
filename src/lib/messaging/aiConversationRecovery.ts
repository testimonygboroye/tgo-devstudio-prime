import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { AIAgent, AITask } from "@/models/AIWorkforce";
import { UnifiedConversation, UnifiedMessage } from "@/models/UnifiedConversation";
import { runProviderCompletionWithFallback } from "@/lib/ai/provider-runtime";
import { mirrorMessageToPersonalWhatsApp } from "@/lib/messaging/whatsappSync";
import { notifyUser } from "@/lib/platform/notifications";
import { writePlatformAuditEvent } from "@/lib/platform/audit";
import { getAdminBasePath } from "@/lib/adminPath";

const RECOVERY_NOTICE = "The TGO AI service is back online. I’m now responding to the message(s) you sent while it was unavailable.";

export async function processPendingAIEmployeeConversationRetries(limit = 1) {
  await connectToDatabase();
  const candidates = await AITask.find({
    status: "failed",
    "operationPayload.source": "ai_conversation",
    "operationPayload.autoRetryPending": true,
    "operationPayload.autoRetryAttempts": { $lt: 10 },
  }).sort({ createdAt: 1 }).limit(Math.max(1, Math.min(2, limit))).select("_id").lean();
  const results: Array<{ taskId: string; status: string }> = [];
  for (const candidate of candidates) {
    const task = await AITask.findOneAndUpdate(
      { _id: candidate._id, status: "failed", "operationPayload.autoRetryPending": true },
      { $set: { status: "running", "operationPayload.autoRetryPending": false, "operationPayload.autoRetryClaimedAt": new Date() } },
      { new: true },
    );
    if (!task) continue;
    try {
      const payload = (task.operationPayload || {}) as Record<string, unknown>;
      const conversationId = String(payload.conversationId || "");
      const sourceMessageId = String(payload.sourceMessageId || "");
      if (!Types.ObjectId.isValid(conversationId) || !Types.ObjectId.isValid(sourceMessageId)) {
        throw new Error("The original conversation message reference is unavailable.");
      }
      const [agent, conversation, sourceMessage] = await Promise.all([
        AIAgent.findOne({ _id: task.agentId, enabled: true, operationalStatus: "ready" }),
        UnifiedConversation.findById(conversationId),
        UnifiedMessage.findOne({ _id: sourceMessageId, conversationId }),
      ]);
      if (!agent || !conversation || !sourceMessage) throw new Error("The AI employee, conversation, or original message is no longer available.");
      const history = await UnifiedMessage.find({ conversationId, deletedAt: { $exists: false }, createdAt: { $lte: sourceMessage.createdAt } })
        .sort({ createdAt: -1 }).limit(25).lean();
      const prompt = history.reverse().map((item) => (item.senderLabel || "Participant") + ": " + item.body).join("\n\n")
        + "\n\nRespond specifically to this earlier message: " + sourceMessage.body;
      const system = (agent.systemInstructions || "") +
        "\n\nYou are replying as " + agent.name + " in TGO DevStudio internal communications. The AI service has recovered after a temporary outage. Respond only to the referenced message. This is a text-only conversational reply; do not claim to have executed tools, changed records, or completed external actions.";
      const completion = await runProviderCompletionWithFallback("", "", system, prompt, "admin");
      if (!completion.text.trim()) throw new Error("The recovered AI provider returned an empty response.");
      const noticeExists = await UnifiedMessage.exists({
        conversationId,
        senderType: "system",
        body: RECOVERY_NOTICE,
        createdAt: { $gt: sourceMessage.createdAt },
      });
      if (!noticeExists) {
        await UnifiedMessage.create({ conversationId, senderType: "system", senderLabel: "TGO system", body: RECOVERY_NOTICE, status: "sent" });
      }
      const quoted = sourceMessage.body.length > 420 ? sourceMessage.body.slice(0, 417) + "…" : sourceMessage.body;
      const reply = await UnifiedMessage.create({
        conversationId,
        senderType: "ai",
        senderLabel: agent.name,
        body: "Regarding your earlier message: “" + quoted + "”\n\n" + completion.text.slice(0, 11500),
        status: "sent",
        threadRootId: sourceMessage.threadRootId || sourceMessage._id,
      });
      task.status = "completed";
      task.result = completion.text.slice(0, 50000);
      task.inputTokens = completion.inputTokens;
      task.outputTokens = completion.outputTokens;
      task.providerRequestId = completion.providerRequestId;
      task.completedAt = new Date();
      task.error = "";
      task.operationPayload = { ...payload, autoRetryPending: false, autoRetryCompletedAt: new Date().toISOString() };
      await task.save();
      conversation.lastMessageAt = new Date();
      await conversation.save();
      await mirrorMessageToPersonalWhatsApp(conversation, reply);
      await notifyUser(task.requestedBy, {
        category: "ai-message",
        title: agent.name + " replied after the interruption",
        body: "Your earlier message has now received an AI response.",
        href: getAdminBasePath() + "/messages?conversationId=" + conversationId,
        actionLabel: "Read AI response",
        priority: "normal",
        sourceType: "AITask",
        sourceId: String(task._id),
        metadata: { conversationId },
      }).catch((error) => console.error("[AI Recovery] Employee conversation notification failed:", error));
      await writePlatformAuditEvent({
        actorType: "ai",
        actorId: String(agent._id),
        actorLabel: agent.name,
        action: "ai.conversation.recovered",
        module: "communications",
        targetType: "AITask",
        targetId: String(task._id),
        outcome: "success",
        metadata: { conversationId, sourceMessageId, inputTokens: completion.inputTokens, outputTokens: completion.outputTokens },
      });
      results.push({ taskId: String(task._id), status: "completed" });
    } catch (error) {
      const payload = (task.operationPayload || {}) as Record<string, unknown>;
      const attempts = Number(payload.autoRetryAttempts || 0) + 1;
      task.status = "failed";
      task.error = (error instanceof Error ? error.message : "AI recovery attempt failed.").slice(0, 1800);
      task.completedAt = new Date();
      task.operationPayload = { ...payload, autoRetryPending: attempts < 10, autoRetryAttempts: attempts, autoRetryLastAttemptAt: new Date().toISOString() };
      await task.save();
      results.push({ taskId: String(task._id), status: attempts < 10 ? "pending" : "failed" });
    }
  }
  return { processed: results.length, completed: results.filter((item) => item.status === "completed").length, results };
}
