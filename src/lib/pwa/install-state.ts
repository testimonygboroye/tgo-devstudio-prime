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
  if (/\\/(client)(\\/|$)/.test(pathname)) return "client";
  if (/\\/(workforce)(\\/|$)/.test(pathname)) return "workforce";
  if (/\\/(admin|control-panel|studio-admin|command-deck)(\\/|$)/.test(pathname)) return "admin";
  return "public";
}
