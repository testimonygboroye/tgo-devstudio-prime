const TASK_REFERENCE_PATTERN = /\bTask reference:\s*[a-f0-9]{24}\b/i;

export function hasTaskReference(value: string): boolean {
  return TASK_REFERENCE_PATTERN.test(value);
}
