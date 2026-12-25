export interface PermissionSetInput {
  create?: boolean;
  edit?: boolean;
  publish?: boolean;
  delete?: boolean;
  viewAnalytics?: boolean;
}

export function sanitizeContentPermissions(
  input: unknown
): Record<string, PermissionSetInput> {
  const result: Record<string, PermissionSetInput> = {};

  if (typeof input !== "object" || input === null) {
    return result;
  }

  for (const [contentType, rawPermissions] of Object.entries(input as Record<string, unknown>)) {
    if (typeof rawPermissions !== "object" || rawPermissions === null) {
      continue;
    }

    const permissions = rawPermissions as Record<string, unknown>;

    result[contentType] = {
      create: Boolean(permissions.create),
      edit: Boolean(permissions.edit),
      publish: Boolean(permissions.publish),
      delete: Boolean(permissions.delete),
      viewAnalytics: Boolean(permissions.viewAnalytics),
    };
  }

  return result;
}

export function sanitizeAnalyticsPermissions(input: unknown) {
  const permissions = (typeof input === "object" && input !== null ? input : {}) as Record<
    string,
    unknown
  >;

  return {
    viewOwnContentAnalytics: Boolean(permissions.viewOwnContentAnalytics),
    viewSiteWideAnalytics: Boolean(permissions.viewSiteWideAnalytics),
    viewFormSubmissionData: Boolean(permissions.viewFormSubmissionData),
  };
}


const FOUNDER_FEATURE_PERMISSIONS = new Set([
  "founder.analytics.view", "founder.analytics.archive", "founder.analytics.rollover",
  "founder.website.access.manage", "founder.website.access.schedule",
  "founder.accounts.delete", "founder.operations.manage", "platform.integrations.manage",
]);
export function sanitizeFeaturePermissions(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return [...new Set(input.filter((value): value is string => typeof value === "string" && FOUNDER_FEATURE_PERMISSIONS.has(value)))];
}
