type NotificationCategoryContext = {
  category?: unknown;
  title?: unknown;
  sourceType?: unknown;
  href?: unknown;
  metadata?: Record<string, unknown>;
};

const CATEGORY_ALIASES: Record<string, string> = {
  "project-request": "client-project-request",
  "project-requests": "client-project-request",
  "client-request": "client-project-request",
  "client-requests": "client-project-request",
  "support-message": "customer-support",
  "support-messages": "customer-support",
  "client-support-message": "customer-support",
  "customer-support-message": "customer-support",
  "client-support-reply": "customer-support-reply",
  "support-reply": "customer-support-reply",
};

export function normalizeNotificationCategory(value: unknown): string {
  const normalized = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-");
  return CATEGORY_ALIASES[normalized] || normalized;
}

export function resolveNotificationCategory(input: NotificationCategoryContext): string {
  const category = normalizeNotificationCategory(input.category);
  const genericCategories = new Set(["", "client", "customer", "project", "support", "message", "activity"]);
  if (!genericCategories.has(category)) return category;

  const context = [
    input.title,
    input.sourceType,
    input.metadata?.module,
    input.metadata?.targetType,
  ].map((value) => String(value || "").toLowerCase().replace(/[_-]+/g, " ")).join(" ");
  const href = String(input.href || "").split(/[?#]/, 1)[0].toLowerCase();

  if (/\b(?:client )?project requests?\b|\bproject requests?\b/.test(context) ||
      /(?:^|\/)project-requests?(?:\/|$)/.test(href)) {
    return "client-project-request";
  }
  if (/\b(?:client|customer) support messages?\b|\bsupport messages?\b/.test(context) ||
      /(?:^|\/)support\/messages?(?:\/|$)/.test(href)) {
    return "customer-support";
  }
  return category;
}

export function resolveNotificationPermissionKey(
  input: NotificationCategoryContext,
  permissionByCategory: Record<string, string>,
): string | undefined {
  return permissionByCategory[resolveNotificationCategory(input)];
}
