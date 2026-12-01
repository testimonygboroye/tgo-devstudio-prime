export function getAdminBasePath(): string {
  const adminPath = (process.env.ADMIN_PATH || "command-deck").trim();
  const normalized = adminPath.startsWith("/") ? adminPath : `/${adminPath}`;
  if (normalized === "/" || normalized.includes("..") || normalized.includes("?") || normalized.includes("#")) {
    throw new Error("ADMIN_PATH must be a private path segment.");
  }
  return normalized.replace(/\/+$/, "");
}
