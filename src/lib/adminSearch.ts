/** Escape user-provided search text before using it in a MongoDB regular expression. */
export function escapeAdminSearch(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").slice(0, 120);
}
