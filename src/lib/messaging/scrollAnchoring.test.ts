import { isNearMessageListBottom, shouldAutoScrollMessagesToLatest } from "@/lib/messaging/scrollAnchoring";

describe("message list scroll anchoring", () => {
  it("treats the bottom and a small threshold as near the latest message", () => {
    expect(isNearMessageListBottom(1000, 800, 200)).toBe(true);
    expect(isNearMessageListBottom(1000, 760, 200)).toBe(true);
  });

  it("does not treat a reader browsing older messages as being at the bottom", () => {
    expect(isNearMessageListBottom(1000, 600, 200)).toBe(false);
  });

  it("scrolls to the latest message when a different conversation is opened", () => {
    expect(shouldAutoScrollMessagesToLatest("conversation-b", "conversation-a", false)).toBe(true);
  });

  it("keeps polling updates anchored only when the reader was already at the bottom", () => {
    expect(shouldAutoScrollMessagesToLatest("conversation-a", "conversation-a", true)).toBe(true);
    expect(shouldAutoScrollMessagesToLatest("conversation-a", "conversation-a", false)).toBe(false);
  });

  it("does not scroll when no conversation is active", () => {
    expect(shouldAutoScrollMessagesToLatest(undefined, "conversation-a", true)).toBe(false);
  });
});
