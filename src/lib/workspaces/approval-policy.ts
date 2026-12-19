export interface ApprovalDecisionMembership {
  status?: string;
  role?: string;
  permissions?: readonly string[];
}

export interface ApprovalDecisionRecord {
  reviewerIds?: readonly unknown[];
}

const MANAGER_ROLES = new Set(["owner", "admin", "manager"]);

/**
 * Keep the approval queue's canDecide hint and the mutation endpoint on the
 * same server-side policy: managers, explicit approvers, or assigned reviewers.
 */
export function canDecideWorkspaceApproval(
  membership: ApprovalDecisionMembership,
  approval: ApprovalDecisionRecord,
  userId: string,
): boolean {
  if (membership.status !== "active") return false;

  return MANAGER_ROLES.has(String(membership.role ?? "")) ||
    Boolean(membership.permissions?.includes("documents.approve")) ||
    Boolean(approval.reviewerIds?.some((reviewerId) => String(reviewerId) === String(userId)));
}
