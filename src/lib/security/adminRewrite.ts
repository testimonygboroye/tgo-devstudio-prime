import { createHmac, timingSafeEqual } from "node:crypto";

const MARKER_VERSION = "v1";
const MAX_MARKER_AGE_MS = 60_000;
const MAX_FUTURE_SKEW_MS = 5_000;

function signatureFor(sourcePath: string, targetPath: string, secret: string, issuedAt: number): string {
  return createHmac("sha256", secret)
    .update([MARKER_VERSION, String(issuedAt), sourcePath, targetPath].join("\n"))
    .digest("base64url");
}

export function createAdminRewriteMarker(
  sourcePath: string,
  targetPath: string,
  secret: string | undefined,
  issuedAt = Date.now(),
): string | null {
  if (!secret || !sourcePath.startsWith("/") || !targetPath.startsWith("/") || !Number.isSafeInteger(issuedAt)) {
    return null;
  }

  return [MARKER_VERSION, String(issuedAt), signatureFor(sourcePath, targetPath, secret, issuedAt)].join(".");
}

export function verifyAdminRewriteMarker(
  marker: string | null,
  sourcePath: string,
  targetPath: string,
  secret: string | undefined,
  now = Date.now(),
): boolean {
  if (!marker || !secret || marker.length > 160) return false;
  if (!sourcePath.startsWith("/") || !targetPath.startsWith("/") || !Number.isSafeInteger(now)) return false;

  const [version, timestamp, suppliedSignature, extra] = marker.split(".");
  if (version !== MARKER_VERSION || !timestamp || !suppliedSignature || extra !== undefined) return false;

  const issuedAt = Number(timestamp);
  if (!Number.isSafeInteger(issuedAt) || issuedAt > now + MAX_FUTURE_SKEW_MS || now - issuedAt > MAX_MARKER_AGE_MS) {
    return false;
  }

  const expectedSignature = signatureFor(sourcePath, targetPath, secret, issuedAt);
  const supplied = Buffer.from(suppliedSignature);
  const expected = Buffer.from(expectedSignature);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

/**
 * Resolve only the private route that the configured public admin path is
 * allowed to rewrite to. This prevents a valid marker for one path from
 * authorizing an unrelated internal route.
 */
export function getInternalAdminRewriteTarget(sourcePath: string, adminBasePath: string): string | null {
  if (!sourcePath.startsWith("/") || sourcePath.includes("?") || sourcePath.includes("#") || sourcePath.includes("\\")) return null;
  if (!adminBasePath.startsWith("/") || adminBasePath === "/" || adminBasePath.includes("..") || adminBasePath.includes("%")) return null;

  // Reject encoded separators and dot segments before route mapping because
  // hosting providers and Next.js may decode paths at different stages.
  let decodedSource: string;
  try { decodedSource = decodeURIComponent(sourcePath); } catch { return null; }
  if (decodedSource.includes("\\") || decodedSource.includes("//") ||
      decodedSource.split("/").some((part) => part === "." || part === "..") ||
      /%2f|%5c|%2e/i.test(sourcePath) || /%2f|%5c|%2e/i.test(decodedSource)) return null;

  const normalizedSource = decodedSource.endsWith("/") ? decodedSource.slice(0, -1) || "/" : decodedSource;
  if (normalizedSource === adminBasePath) return "/admin/dashboard";
  if (normalizedSource.startsWith(adminBasePath + "/")) {
    const remainder = normalizedSource.slice(adminBasePath.length);
    if (remainder.split("/").some((part) => part === "." || part === "..")) return null;
    return "/admin" + remainder;
  }
  return null;
}
