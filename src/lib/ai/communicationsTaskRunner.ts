import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { AIAgent, AITask } from "@/models/AIWorkforce";
import { AIMemory } from "@/models/AIKnowledge";
import { UnifiedConversation, UnifiedMessage } from "@/models/UnifiedConversation";
import { runProviderCompletionWithFallback } from "@/lib/ai/provider-runtime";
import { notifyUser } from "@/lib/platform/notifications";
import { getAdminBasePath } from "@/lib/adminPath";

const RETRY_DELAY_MS = 5 * 60 * 1000;
const MAX_TASK_OUTPUT = 45000;

function isRetryableAIError(message: string) {
  return /temporar|unavailable|timeout|timed out|abort|rate.?limit|\b429\b|\b500\b|\b502\b|\b503\b|\b504\b|all available models|all ranked models|provider.*failed|fetch failed|network|ECONN|ENOTFOUND/i.test(message);
}

function taskConversationHref(conversationId: string) {
  return getAdminBasePath() + "/messages?conversationId=" + encodeURIComponent(conversationId);
}

async function findTaskConversation(task: any) {
  const conversationId = String(task.operationPayload?.conversationId || "");
  if (!Types.ObjectId.isValid(conversationId) || !Types.ObjectId.isValid(String(task.requestedBy))) return null;
  return UnifiedConversation.findOne({
    _id: conversationId,
    kind: "ai",
    aiAgentId: task.agentId,
    memberIds: new Types.ObjectId(String(task.requestedBy)),
  }).lean();
}

async function createTaskSystemMessage(conversationId: string, body: string, threadRootId?: Types.ObjectId) {
  const message = await UnifiedMessage.create({
    conversationId: new Types.ObjectId(conversationId),
    senderType: "system",
    senderLabel: "TGO Task System",
    body: body.slice(0, 4000),
    messageType: "system",
    status: "sent",
    readBy: [],
    ...(threadRootId ? { threadRootId } : {}),
  });
  await UnifiedConversation.updateOne(
    { _id: conversationId },
    { $set: { lastMessageAt: message.createdAt || new Date() } },
  );
  return message;
}

async function notifyTaskOwner(task: any, agentName: string, title: string, body: string, priority: "normal" | "high" = "normal") {
  const conversationId = String(task.operationPayload?.conversationId || "");
  const href = Types.ObjectId.isValid(conversationId)
    ? taskConversationHref(conversationId)
    : getAdminBasePath() + "/ai-workforce?tab=tasks&taskId=" + String(task._id);
  await notifyUser(String(task.requestedBy), {
    category: priority === "high" ? "ai-task-failed" : "ai-task-retry",
    title,
    body,
    href,
    actionLabel: "View task",
    priority,
    requiresAction: priority === "high",
    sourceType: "AITask",
    sourceId: String(task._id),
    dedupeKey: "ai-communications-task:" + String(task._id) + ":" + title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    metadata: { taskId: String(task._id), agentName },
  }).catch(() => undefined);
}

/**
 * Runs one approved, text-only task created from the AI employee messaging
 * composer. Tasks requiring approval remain in awaiting_approval until a
 * founder approves them. Tool-backed operations are deliberately excluded.
 */
export async function processQueuedCommunicationsAITasks(limit = 1) {
  await connectToDatabase();
  const now = new Date();
  const processed: Array<{ taskId: string; status: string }> = [];

  // Recover a worker run that was terminated by the host before it could save a result.
  await AITask.updateMany(
    { status: "running", "operationPayload.source": "communications", startedAt: { $lt: new Date(now.getTime() - 10 * 60 * 1000) } },
    { $set: { status: "queued", autoRetryPending: true, nextAttemptAt: now, error: "The previous task worker stopped before saving a result. The task was safely re-queued." } },
  );

  for (let index = 0; index < Math.max(1, Math.min(2, limit)); index += 1) {
    const candidate = await AITask.findOne({
      status: "queued",
      "operationPayload.source": "communications",
      $or: [{ operation: { $exists: false } }, { operation: null }, { operation: "" }],
      $and: [
        { $or: [{ nextAttemptAt: { $exists: false } }, { nextAttemptAt: null }, { nextAttemptAt: { $lte: now } }] },
      ],
    }).sort({ nextAttemptAt: 1, createdAt: 1 });

    if (!candidate) break;

    const agent = await AIAgent.findOne({
      _id: candidate.agentId,
      enabled: true,
      operationalStatus: "ready",
      disabledAt: { $exists: false },
    });
    if (!agent) {
      await AITask.updateOne(
        { _id: candidate._id, status: "queued" },
        { $set: { nextAttemptAt: new Date(now.getTime() + RETRY_DELAY_MS), error: "The assigned AI employee is not currently ready. The task remains queued." } },
      );
      processed.push({ taskId: String(candidate._id), status: "deferred-agent-not-ready" });
      continue;
    }

    if (agent.requiresApproval && !candidate.approvedBy) {
      await AITask.updateOne(
        { _id: candidate._id, status: "queued" },
        { $set: { status: "awaiting_approval", error: "Founder approval is required before this task can run." }, $unset: { nextAttemptAt: 1 } },
      );
      await notifyTaskOwner(candidate, agent.name, "AI task waiting for approval", agent.name + " needs your approval before starting: " + candidate.title, "high");
      processed.push({ taskId: String(candidate._id), status: "awaiting_approval" });
      continue;
    }

    const task = await AITask.findOneAndUpdate(
      { _id: candidate._id, status: "queued" },
      { $set: { status: "running", startedAt: now, error: "" }, $unset: { nextAttemptAt: 1 }, $inc: { executionAttempts: 1 } },
      { new: true },
    );
    if (!task) continue;

    const taskId = String(task._id);
    let conversationId = "";
    let threadRootId: Types.ObjectId | undefined;

    try {
      const conversation = await findTaskConversation(task);
      conversationId = conversation ? String(conversation._id) : "";
      const assignmentMessage = conversationId
        ? await UnifiedMessage.findOne({ conversationId, senderType: "system", body: { $regex: taskId } }).sort({ createdAt: 1 }).lean()
        : null;
      threadRootId = assignmentMessage?.threadRootId || assignmentMessage?._id;

      if (task.autoRetryPending && !task.recoveryNoticeSentAt && conversationId) {
        await createTaskSystemMessage(
          conversationId,
          "The AI service is back online. " + agent.name + " is resuming your assigned task now. Task reference: " + taskId,
          threadRootId,
        ).catch((messageError) => console.error("[AI Communications Tasks] Recovery notice could not be added:", messageError));
        task.recoveryNoticeSentAt = new Date();
        await task.save();
      }

      const dayStart = new Date(now);
      dayStart.setHours(0, 0, 0, 0);
      const usage = await AITask.aggregate([
        { $match: { agentId: agent._id, requestedBy: String(task.requestedBy), status: { $in: ["completed", "running", "failed"] }, $or: [{ startedAt: { $gte: dayStart } }, { completedAt: { $gte: dayStart } }] } },
        { $group: { _id: null, tokens: { $sum: { $add: ["$inputTokens", "$outputTokens"] } } } },
      ]);
      const usedTokens = Number(usage[0]?.tokens || 0);
      if (usedTokens >= Number(agent.maxDailyTokens || 100000)) {
        throw new Error("Agent daily token budget exhausted. The task was stopped safely and requires a later retry.");
      }

      const memory = agent.memoryConfig?.enabled
        ? await AIMemory.find({
            active: true,
            $and: [{ $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }] }],
            $or: [{ scope: "shared" as const }, { scope: "agent" as const, agentId: agent._id }, ...(agent.memoryKey ? [{ scope: "agent" as const, agentMemoryKey: agent.memoryKey }] : [])],
          }).sort({ updatedAt: -1 }).limit(12).select("title content scope").lean()
        : [];
      const priorTasks = await AITask.find({
        agentId: agent._id,
        requestedBy: String(task.requestedBy),
        _id: { $ne: task._id },
        status: "completed",
        result: { $exists: true, $ne: "" },
      }).select("title result completedAt").sort({ completedAt: -1 }).limit(4).lean();

      const memoryContext = [
        ...memory.map((item) => "[" + item.scope + " memory] " + item.title + ": " + item.content),
        ...priorTasks.map((item) => "[Previous completed task] " + item.title + ": " + String(item.result || "").slice(0, 1600)),
      ].join("\n\n").slice(0, 12000);

      const systemPrompt = String(agent.systemInstructions || "")
        + "\n\nYou are completing a text-only task assigned through TGO DevStudio communications. Produce the requested deliverable clearly and completely. You have no external tools in this task runner: never claim to have sent messages, changed records, deployed code, accessed external systems, or completed real-world actions. If the request requires an external action or permission, state exactly what is needed instead of pretending it was done."
        + (memoryContext ? "\n\nRelevant approved memory and prior task context:\n" + memoryContext : "");
      const prompt = "TASK TITLE: " + task.title + "\n\nTASK INSTRUCTIONS:\n" + task.input;
      const completion = await runProviderCompletionWithFallback("", "", systemPrompt, prompt, "admin");
      const resultText = String(completion.text || "").trim();
      if (!resultText) throw new Error("The AI provider returned an empty task result.");

      task.status = "completed";
      task.result = resultText.slice(0, MAX_TASK_OUTPUT);
      task.error = "";
      task.completedAt = new Date();
      task.autoRetryPending = false;
      task.nextAttemptAt = undefined;
      task.inputTokens = Math.max(Number(task.inputTokens || 0), Math.ceil(String(task.input || "").length / 4));
      task.outputTokens = Math.ceil(resultText.length / 4);
      await task.save();

      if (conversationId) {
        const message = await UnifiedMessage.create({
          conversationId: new Types.ObjectId(conversationId),
          senderType: "ai",
          senderId: agent._id,
          senderLabel: agent.name,
          body: "Task completed: " + task.title + "\nTask reference: " + taskId + "\n\n" + resultText.slice(0, 40000),
          messageType: "text",
          status: "sent",
          readBy: [],
          ...(threadRootId ? { threadRootId } : {}),
        }).catch((messageError) => {
          console.error("[AI Communications Tasks] Result message could not be posted; result remains saved on the task:", messageError);
          return null;
        });
        if (message) await UnifiedConversation.updateOne({ _id: conversationId }, { $set: { lastMessageAt: message.createdAt || new Date() } });
      }

      await notifyTaskOwner(task, agent.name, agent.name + " completed your task", "Your assigned task is complete: " + task.title);
      processed.push({ taskId, status: "completed" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "The AI task could not be completed.";
      const retryable = isRetryableAIError(message);
      const maxRetries = Math.max(0, Math.min(5, Number(agent.executionConfig?.maxRetries ?? 2)));
      const shouldRetry = retryable && task.executionAttempts <= maxRetries;
      task.error = message.slice(0, 2000);
      task.autoRetryPending = shouldRetry;
      task.status = shouldRetry ? "queued" : "failed";
      task.completedAt = shouldRetry ? undefined : new Date();
      task.nextAttemptAt = shouldRetry ? new Date(Date.now() + RETRY_DELAY_MS) : undefined;
      await task.save();

      if (conversationId && shouldRetry && !task.recoveryNoticeSentAt) {
        await createTaskSystemMessage(
          conversationId,
          "The AI service is temporarily unavailable. Your task is safely saved and will retry automatically when AI service is available again. You do not need to assign it again. Task reference: " + taskId,
          threadRootId,
        ).catch((messageError) => console.error("[AI Communications Tasks] Retry notice could not be added:", messageError));
      } else if (conversationId && !shouldRetry) {
        await createTaskSystemMessage(
          conversationId,
          "This task could not be completed automatically. It has been marked for review. Open AI Command Centre → Tasks for the error details and next action. Task reference: " + taskId,
          threadRootId,
        ).catch((messageError) => console.error("[AI Communications Tasks] Failure notice could not be added:", messageError));
      }

      if (shouldRetry) {
        await notifyTaskOwner(task, agent.name, "AI task temporarily paused", "Your task is saved and will retry automatically: " + task.title);
        processed.push({ taskId, status: "retrying" });
      } else {
        await notifyTaskOwner(task, agent.name, "AI task needs attention", "The task could not be completed automatically and needs review: " + task.title, "high");
        processed.push({ taskId, status: "failed" });
      }
    }
  }

  return { processed: processed.length, tasks: processed };
}
