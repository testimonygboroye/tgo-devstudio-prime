export function isNearMessageListBottom(scrollHeight: number, scrollTop: number, clientHeight: number, threshold = 80): boolean {
  return Math.max(0, scrollHeight - scrollTop - clientHeight) <= Math.max(0, threshold);
}

export function shouldAutoScrollMessagesToLatest(
  activeConversationId: string | undefined,
  previousConversationId: string | null,
  wasAtBottom: boolean,
): boolean {
  if (!activeConversationId) return false;
  return activeConversationId !== previousConversationId || wasAtBottom;
}
