import { resolvePwaInstalledState } from "../pwa/install-state";

describe("PWA installed-state recovery", () => {
  it("recognizes an app running in standalone display mode", () => {
    expect(resolvePwaInstalledState(true, false)).toBe(true);
  });

  it("does not trust a stale installed marker when the browser offers installation again", () => {
    expect(resolvePwaInstalledState(false, true, true)).toBe(false);
  });

  it("preserves the installed marker when no new install offer is available", () => {
    expect(resolvePwaInstalledState(false, true)).toBe(true);
  });

  it("does not report installed when neither standalone mode nor a marker exists", () => {
    expect(resolvePwaInstalledState(false, false)).toBe(false);
  });
});
