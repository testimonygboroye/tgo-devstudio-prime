export function resolvePwaInstalledState(
  standalone: boolean,
  persistedInstalled: boolean,
  installPromptAvailable = false,
): boolean {
  if (standalone) return true;
  if (installPromptAvailable) return false;
  return persistedInstalled;
}


export type PwaAppKey = "public" | "admin" | "client" | "workforce";

export function getPwaAppKey(pathname: string): PwaAppKey {
  if (/\/(client)(\/|$)/.test(pathname)) return "client";
  if (/\/(workforce)(\/|$)/.test(pathname)) return "workforce";
  if (/\/(admin|control-panel|studio-admin|command-deck)(\/|$)/.test(pathname)) return "admin";
  return "public";
}

export function isInstallPromptForApp(
  promptAppKey: PwaAppKey | null,
  appKey: PwaAppKey,
): boolean {
  return promptAppKey === appKey;
}

export function canAdoptInstallPrompt(
  promptAppKey: PwaAppKey | null,
  appKey: PwaAppKey,
  isFreshOffer: boolean,
): boolean {
  return isFreshOffer || promptAppKey === null || isInstallPromptForApp(promptAppKey, appKey);
}
