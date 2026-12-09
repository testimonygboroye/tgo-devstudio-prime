import { canAdoptInstallPrompt, getPwaAppKey, isInstallPromptForApp, resolvePwaInstalledState } from "../pwa/install-state";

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

describe("PWA portal app-key detection", () => {
  it.each([
    ["/", "public"],
    ["/about", "public"],
    ["/admin", "admin"],
    ["/admin/settings", "admin"],
    ["/control-panel", "admin"],
    ["/studio-admin/users", "admin"],
    ["/command-deck", "admin"],
    ["/client", "client"],
    ["/client/projects", "client"],
    ["/workforce", "workforce"],
    ["/workforce/tasks", "workforce"],
  ])("classifies %s as %s", (pathname, expected) => {
    expect(getPwaAppKey(pathname)).toBe(expected);
  });
});

describe("PWA install-prompt app binding", () => {
  it("only exposes a deferred prompt to the app that captured it", () => {
    expect(isInstallPromptForApp("public", "public")).toBe(true);
    expect(isInstallPromptForApp("public", "admin")).toBe(false);
    expect(isInstallPromptForApp(null, "admin")).toBe(false);
  });

  it("does not rebind a stale prompt when navigation changes app scope", () => {
    expect(canAdoptInstallPrompt("public", "admin", false)).toBe(false);
  });

  it("allows a fresh browser offer to bind to the current app", () => {
    expect(canAdoptInstallPrompt("public", "admin", true)).toBe(true);
    expect(canAdoptInstallPrompt(null, "admin", false)).toBe(true);
  });
});
