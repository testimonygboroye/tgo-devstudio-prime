import { NextRequest, NextResponse } from "next/server";
import { authorizePlatformCron } from "@/lib/platform/cronAuth";
import { processPendingAIChatRetries } from "@/lib/ai/chatbot-runtime";
import { processPendingAIEmployeeConversationRetries } from "@/lib/messaging/aiConversationRecovery";
import { processPendingAIEmployeeConversationRetries } from "@/lib/messaging/aiConversationRecovery";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 50;

export async function GET(request: NextRequest) {
  if (!(await authorizePlatformCron(request))) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  try {
    const [chatbots, employeeChats] = await Promise.all([
      processPendingAIChatRetries(1),
      processPendingAIEmployeeConversationRetries(1),
    ]);
    return NextResponse.json({ status: "ok", chatbots, employeeChats });
  } catch (error) {
    console.error("[AI Recovery] Chat recovery worker failed:", error);
    return NextResponse.json({ status: "error", message: "AI chat recovery could not complete this run." }, { status: 500 });
  }
}
