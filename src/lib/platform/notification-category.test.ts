import { normalizeNotificationCategory, resolveNotificationCategory, resolveNotificationPermissionKey } from "./notification-category";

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

describe("notification recipient permission routing", () => {
  const permissions = {
    "client-project-request": "commercial",
    "customer-support": "customerSupport",
  };

  it("routes generic client project-request events to commercial viewers", () => {
    expect(resolveNotificationPermissionKey({
      category: "client",
      title: "Created client",
      metadata: { module: "client_project_requests" },
    }, permissions)).toBe("commercial");
  });

  it("routes generic client support-message events to support viewers", () => {
    expect(resolveNotificationPermissionKey({
      category: "client",
      title: "Updated client",
      metadata: { targetType: "support_message" },
    }, permissions)).toBe("customerSupport");
  });

  it("does not grant a module permission to an unrelated generic client event", () => {
    expect(resolveNotificationPermissionKey({
      category: "client",
      title: "Updated client",
      metadata: { module: "clients", targetType: "client" },
    }, permissions)).toBeUndefined();
  });
});
