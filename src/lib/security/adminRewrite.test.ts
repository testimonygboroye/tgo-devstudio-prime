import {
  createAdminRewriteMarker,
  getInternalAdminRewriteTarget,
  verifyAdminRewriteMarker,
} from "./adminRewrite";

describe("internal admin rewrite marker", () => {
  const secret = "test-only-signing-secret";
  const source = "/command-deck/clients";
  const target = "/admin/clients";

  it("accepts a valid short-lived server-signed rewrite marker", () => {
    const marker = createAdminRewriteMarker(source, target, secret, 10_000);
    expect(marker).toBeTruthy();
    expect(verifyAdminRewriteMarker(marker, source, target, secret, 10_500)).toBe(true);
  });

  it("rejects a client-forged or altered marker", () => {
    const marker = createAdminRewriteMarker(source, target, secret, 10_000);
    expect(verifyAdminRewriteMarker("1", source, target, secret, 10_500)).toBe(false);
    expect(verifyAdminRewriteMarker(marker, "/command-deck/finance", target, secret, 10_500)).toBe(false);
    expect(verifyAdminRewriteMarker(marker, source, "/admin/finance", secret, 10_500)).toBe(false);
    expect(verifyAdminRewriteMarker(marker, source, target, "different-secret", 10_500)).toBe(false);
  });

  it("fails closed when the signing secret or marker is unavailable", () => {
    const marker = createAdminRewriteMarker(source, target, undefined, 10_000);
    expect(marker).toBeNull();
    expect(verifyAdminRewriteMarker(null, source, target, secret, 10_500)).toBe(false);
    expect(verifyAdminRewriteMarker("v1.10000.invalid", source, target, undefined, 10_500)).toBe(false);
  });

  it("rejects expired and implausibly future-dated markers", () => {
    const marker = createAdminRewriteMarker(source, target, secret, 10_000);
    expect(verifyAdminRewriteMarker(marker, source, target, secret, 70_001)).toBe(false);
    const futureMarker = createAdminRewriteMarker(source, target, secret, 20_000);
    expect(verifyAdminRewriteMarker(futureMarker, source, target, secret, 10_000)).toBe(false);
  });

  it("maps only the configured private admin entry to its matching internal route", () => {
    expect(getInternalAdminRewriteTarget("/command-deck", "/command-deck")).toBe("/admin/dashboard");
    expect(getInternalAdminRewriteTarget("/command-deck/", "/command-deck")).toBe("/admin/dashboard");
    expect(getInternalAdminRewriteTarget("/command-deck/clients", "/command-deck")).toBe("/admin/clients");
    expect(getInternalAdminRewriteTarget("/admin/clients", "/command-deck")).toBeNull();
    expect(getInternalAdminRewriteTarget("/command-deck-other", "/command-deck")).toBeNull();
    expect(getInternalAdminRewriteTarget("/command-deck/clients?x=1", "/command-deck")).toBeNull();
    expect(getInternalAdminRewriteTarget("/command-deck/%2e%2e/finance", "/command-deck")).toBeNull();
    expect(getInternalAdminRewriteTarget("/command-deck/%2Fadmin", "/command-deck")).toBeNull();
    expect(getInternalAdminRewriteTarget("/command-deck/%252e%252e/finance", "/command-deck")).toBeNull();
    expect(getInternalAdminRewriteTarget("/command-deck\\\\finance", "/command-deck")).toBeNull();
  });
});
