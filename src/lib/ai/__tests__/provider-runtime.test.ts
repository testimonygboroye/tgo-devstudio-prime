import { isProviderWideFailure, isProviderEligibleForLiveRouting } from "@/lib/ai/provider-failure";

describe("global AI provider routing eligibility", () => {
  it("rechecks enabled providers even when their previous test failed", () => {
    expect(isProviderEligibleForLiveRouting({ enabled: true, archivedAt: null, disabledAt: null })).toBe(true);
  });

  it("does not let historical test status control current routing", () => {
    const provider = { enabled: true, archivedAt: null, disabledAt: null, lastTestStatus: "failed" };
    expect(isProviderEligibleForLiveRouting(provider)).toBe(true);
  });

  it("excludes disabled and archived providers", () => {
    expect(isProviderEligibleForLiveRouting({ enabled: false })).toBe(false);
    expect(isProviderEligibleForLiveRouting({ enabled: true, disabledAt: new Date() })).toBe(false);
    expect(isProviderEligibleForLiveRouting({ enabled: true, archivedAt: new Date() })).toBe(false);
  });
});

describe("AI provider failure scope", () => {
  it("disables a provider only for credential or permission failures", () => {
    expect(isProviderWideFailure(401)).toBe(true);
    expect(isProviderWideFailure(403)).toBe(true);
    expect(isProviderWideFailure(429)).toBe(false);
    expect(isProviderWideFailure(500)).toBe(false);
    expect(isProviderWideFailure(undefined)).toBe(false);
  });
});
