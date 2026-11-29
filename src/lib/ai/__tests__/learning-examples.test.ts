jest.mock("@/models/AIKnowledge", () => ({ AIMemory: { findOneAndUpdate: jest.fn(), find: jest.fn() } }));

import { isHighQualityLearningExample, sanitizeLearningExample } from "@/lib/ai/learning-examples";

describe("AI workforce learning quality gate", () => {
  it("redacts personal contact details, links and credential-like values", () => {
    const cleaned = sanitizeLearningExample("Please contact support@example.com or call +234 801 234 5678. Visit https://example.com and use sk-12345678901234567890 only in secure systems.");
    expect(cleaned).toContain("[email redacted]");
    expect(cleaned).toContain("[phone redacted]");
    expect(cleaned).toContain("[link redacted]");
    expect(cleaned).toContain("[secret redacted]");
    expect(cleaned).not.toContain("support@example.com");
  });

  it("rejects abusive, short and low-quality content", () => {
    expect(isHighQualityLearningExample("This is a bad response, you idiot.")).toBe(false);
    expect(isHighQualityLearningExample("Thanks for contacting us.")).toBe(false);
  });

  it("accepts a complete professional customer response", () => {
    const sample = "Thank you for explaining the issue. We have reviewed the information you shared and understand how this affects your work. Our team will verify the remaining details and provide a clear update before any change is made.";
    expect(isHighQualityLearningExample(sample)).toBe(true);
  });
});
