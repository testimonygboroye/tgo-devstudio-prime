export function resolvePwaInstalledState(
  standalone: boolean,
  persistedInstalled: boolean,
  installPromptAvailable = false,
): boolean {
  if (standalone) return true;
  if (installPromptAvailable) return false;
  return persistedInstalled;
}
