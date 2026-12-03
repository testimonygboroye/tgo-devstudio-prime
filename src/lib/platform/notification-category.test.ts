import { normalizeNotificationCategory, resolveNotificationCategory } from "./notification-category";

describe("notification category normalization", () => {
  it("normalizes underscore and space aliases to the canonical categories", () => {
    expect(normalizeNotificationCategory("client_project_request")).toBe("client-project-request");
    expect(normalizeNotificationCategory("support message")).toBe("customer-support");
    expect(normalizeNotificationCategory("customer_support_message")).toBe("customer-support");
    expect(normalizeNotificationCategory("client_support_reply")).toBe("customer-support-reply");
  });

  it("recognizes a client project request when the producer supplied a generic client category", () => {
    expect(resolveNotificationCategory({
      category: "client",
      title: "Created client",
      metadata: { module: "client_project_requests" }
    })).toBe("client-project-request");
  });

  it("recognizes a support message from safe event metadata", () => {
    expect(resolveNotificationCategory({
      category: "client",
      title: "Updated client",
      metadata: { targetType: "support_message" }
    })).toBe("customer-support");
  });

  it("does not reinterpret specific unrelated categories or generic client account events", () => {
    expect(resolveNotificationCategory({
      category: "project-change-request",
      title: "Client submitted a project request",
      metadata: { module: "projects" }
    })).toBe("project-change-request");
    expect(resolveNotificationCategory({
      category: "client",
      title: "Updated client",
      metadata: { module: "clients", targetType: "client" }
    })).toBe("client");
  });
});
