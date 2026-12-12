import { canDecideWorkspaceApproval } from "@/lib/workspaces/approval-policy";

describe("workspace approval decision policy", () => {
  const userId = "64a000000000000000000001";
  const otherUserId = "64a000000000000000000002";
  const approval = { reviewerIds: [userId] };

  test("allows active managers to decide any workspace approval", () => {
    expect(canDecideWorkspaceApproval(
      { status: "active", role: "manager", permissions: [] },
      { reviewerIds: [otherUserId] },
      userId,
    )).toBe(true);
  });

  test("allows an active member with the explicit documents.approve permission", () => {
    expect(canDecideWorkspaceApproval(
      { status: "active", role: "member", permissions: ["documents.approve"] },
      { reviewerIds: [otherUserId] },
      userId,
    )).toBe(true);
  });

  test("allows an assigned reviewer without a separate approval permission", () => {
    expect(canDecideWorkspaceApproval(
      { status: "active", role: "member", permissions: [] },
      approval,
      userId,
    )).toBe(true);
  });

  test("denies an unrelated member", () => {
    expect(canDecideWorkspaceApproval(
      { status: "active", role: "member", permissions: [] },
      { reviewerIds: [otherUserId] },
      userId,
    )).toBe(false);
  });

  test("denies inactive memberships even when the user was assigned", () => {
    expect(canDecideWorkspaceApproval(
      { status: "suspended", role: "manager", permissions: ["documents.approve"] },
      approval,
      userId,
    )).toBe(false);
  });
});
