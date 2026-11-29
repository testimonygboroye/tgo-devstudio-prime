jest.mock("@/models/PlatformAuditEvent", () => ({ __esModule: true, default: { find: jest.fn() } }));
jest.mock("@/models/AIKnowledge", () => ({ AIMemory: { findOneAndUpdate: jest.fn() } }));
jest.mock("@/models/AIWorkforce", () => ({ AIAgent: { find: jest.fn() } }));

import {
  buildPlatformActivityLearningText,
  classifyPlatformActivity,
  isEligiblePlatformActivity,
} from "@/lib/ai/platform-activity-learning";

describe("approved platform activity learning", () => {
  it("maps successful admin work to the responsible role memory", () => {
    expect(classifyPlatformActivity("support", "support.reply.sent")).toBe("customer-support-style");
    expect(classifyPlatformActivity("contact", "contact.status.updated")).toBe("client-enquiry-style");
    expect(classifyPlatformActivity("sales", "sales.lead.followup")).toBe("sales-style");
    expect(classifyPlatformActivity("projects", "project.status.updated")).toBe("project-management-style");
    expect(classifyPlatformActivity("finance", "invoice.created")).toBe("finance-operations-style");
    expect(classifyPlatformActivity("workforce", "employee.onboarding.updated")).toBe("people-operations-style");
  });

  it("rejects destructive and sensitive activity from learning", () => {
    expect(isEligiblePlatformActivity("finance", "payment.refund.completed")).toBe(false);
    expect(isEligiblePlatformActivity("workforce", "employee.salary.updated")).toBe(false);
    expect(isEligiblePlatformActivity("security", "security.permission.changed")).toBe(false);
    expect(isEligiblePlatformActivity("projects", "project.status.updated")).toBe(true);
    expect(isEligiblePlatformActivity("contact", "contact.status.updated")).toBe(true);
  });

  it("stores only a generic workflow pattern, never identifiers or metadata", () => {
    const pattern = buildPlatformActivityLearningText({
      module: "projects",
      action: "project.status.updated",
      targetType: "DeliveryProject",
    });
    expect(pattern).toContain("project.status.updated");
    expect(pattern).toContain("DeliveryProject");
    expect(pattern).not.toContain("customer@example.com");
    expect(pattern).not.toContain("payment amount");
  });
});
