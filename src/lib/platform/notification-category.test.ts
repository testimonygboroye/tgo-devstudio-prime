import { normalizeNotificationCategory, resolveNotificationCategory, resolveNotificationPermissionKey } from "./notification-category";

describe("notification category normalization", () => {
  it("normalizes aliases to canonical categories", () => {
    expect(normalizeNotificationCategory("client_project_request")).toBe("client-project-request");
    expect(normalizeNotificationCategory("support message")).toBe("customer-support");
    expect(normalizeNotificationCategory("customer_support_message")).toBe("customer-support");
    expect(normalizeNotificationCategory("client_support_reply")).toBe("customer-support-reply");
  });

  it("routes generic client events using safe module metadata", () => {
    expect(resolveNotificationCategory({ category: "client", title: "Created client", metadata: { module: "client_project_requests" } })).toBe("client-project-request");
    expect(resolveNotificationCategory({ category: "client", title: "Updated client", metadata: { targetType: "support_message" } })).toBe("customer-support");
  });

  it("does not reinterpret specific unrelated categories or generic client-account events", () => {
    expect(resolveNotificationCategory({ category: "project-change-request", title: "Client submitted a project request", metadata: { module: "projects" } })).toBe("project-change-request");
    expect(resolveNotificationCategory({ category: "client", title: "Updated client", metadata: { module: "clients", targetType: "client" } })).toBe("client");
  });
});

describe("notification permission routing", () => {
  const permissions = { "client-project-request": "commercial", "customer-support": "customerSupport" };
  it("routes project requests and support messages to their existing module viewers", () => {
    expect(resolveNotificationPermissionKey({ category: "client", title: "Created client", metadata: { module: "client_project_requests" } }, permissions)).toBe("commercial");
    expect(resolveNotificationPermissionKey({ category: "client", title: "Updated client", metadata: { targetType: "support_message" } }, permissions)).toBe("customerSupport");
  });
  it("does not grant unrelated client-account events an extra module permission", () => {
    expect(resolveNotificationPermissionKey({ category: "client", title: "Updated client", metadata: { module: "clients", targetType: "client" } }, permissions)).toBeUndefined();
  });
});
