import { createHmac, timingSafeEqual } from "node:crypto";

export const PRELAUNCH_ACCESS_COOKIE = "tgo_preview_access";
export const PRELAUNCH_ACCESS_MAX_AGE = 60 * 60 * 12;

export function createPreviewAccessToken(secret: string): string {
  return createHmac("sha256", secret)
    .update("tgo-devstudio-prelaunch-preview-v1")
    .digest("hex");
}

export function hasValidPreviewAccess(value: string | undefined, secret: string): boolean {
  if (!value) return false;
  const expected = Buffer.from(createPreviewAccessToken(secret), "hex");
  let actual: Buffer;
  try {
    actual = Buffer.from(value, "hex");
  } catch {
    return false;
  }
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function safePreviewReturnPath(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\\\")) {
    return "/admin";
  }
  try {
    const parsed = new URL(value, "https://preview.invalid");
    if (parsed.origin !== "https://preview.invalid") return "/admin";
    return parsed.pathname + parsed.search + parsed.hash;
  } catch {
    return "/admin";
  }
}
