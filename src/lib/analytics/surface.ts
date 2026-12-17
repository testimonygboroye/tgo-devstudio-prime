export type AnalyticsSurface = "public" | "client" | "workforce" | "admin";

export function getAnalyticsSurface(pathname: string, host = ""): AnalyticsSurface {
  const path = (pathname || "/").split("?")[0].split("#")[0].toLowerCase();
  const normalizedHost = host.toLowerCase().split(":")[0];
  if (path === "/admin" || path.startsWith("/admin/") || path === "/command-deck" || path.startsWith("/command-deck/") || path.startsWith("/api/admin/")) return "admin";
  if (path === "/workforce" || path.startsWith("/workforce/") || path.startsWith("/staff/") || path.startsWith("/employee/")) return "workforce";
  if (path === "/client" || path.startsWith("/client/") || path.startsWith("/clients/") || path.startsWith("/customer/")) return "client";
  if (normalizedHost.startsWith("client.")) return "client";
  if (normalizedHost.startsWith("workforce.")) return "workforce";
  if (normalizedHost.startsWith("admin.")) return "admin";
  return "public";
}


export function parseAnalyticsSurface(value: string | null | undefined): AnalyticsSurface {
  switch (value) {
    case "client": return "client";
    case "workforce": return "workforce";
    case "admin": return "admin";
    default: return "public";
  }
}
