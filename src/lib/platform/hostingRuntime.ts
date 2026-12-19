/**
 * Hosting runtime adapter registry.
 *
 * Product features must depend on this provider-neutral contract, never on a
 * specific vendor. Known providers are detected from trusted deployment
 * environment variables; custom hosts can register through environment config.
 */
export type HostingProviderId = string;

export interface HostingRuntime {
  provider: HostingProviderId;
  canonicalHost: string;
  isManagedRuntime: boolean;
  priority: number;
}

type ProviderAdapter = {
  id: string;
  detect: (host: string) => boolean;
  canonicalHost: (host: string) => string;
  environmentFlag?: string;
  defaultPriority: number;
};

const adapters: ProviderAdapter[] = [
  { id: "vercel", detect: (host) => host.endsWith(".vercel.app"), canonicalHost: (host) => host === "tgo-devstudio-prime.vercel.app" ? host : host, environmentFlag: "VERCEL", defaultPriority: 1 },
  { id: "render", detect: (host) => host.endsWith(".onrender.com"), canonicalHost: (host) => host, environmentFlag: "RENDER", defaultPriority: 2 },
  { id: "netlify", detect: (host) => host.endsWith(".netlify.app"), canonicalHost: (host) => host, environmentFlag: "NETLIFY", defaultPriority: 3 },
];

function normalizeHost(value?: string): string {
  return (value || "").trim().toLowerCase().replace(/^https?:\/\//, "").split(/[/:?#]/)[0] || "";
}

function customAdapter(host: string): ProviderAdapter | undefined {
  const raw = process.env.TGO_HOSTING_ADAPTERS;
  if (!raw) return undefined;
  try {
    const entries = JSON.parse(raw) as Array<{ id?: string; domains?: string[]; canonicalHost?: string; priority?: number }>;
    const match = entries.find((entry) => entry.id && Array.isArray(entry.domains) && entry.domains.some((domain) => {
      const normalized = normalizeHost(domain);
      return normalized && (host === normalized || host.endsWith("." + normalized));
    }));
    if (!match?.id) return undefined;
    return {
      id: match.id,
      detect: () => true,
      canonicalHost: () => normalizeHost(match.canonicalHost) || host,
      defaultPriority: Number.isFinite(match.priority) ? Number(match.priority) : 100,
    };
  } catch {
    return undefined;
  }
}

export function getHostingRuntime(hostValue?: string): HostingRuntime {
  const host = normalizeHost(hostValue || process.env.TGO_CANONICAL_HOST || process.env.VERCEL_URL || process.env.RENDER_EXTERNAL_HOSTNAME || process.env.URL || process.env.DEPLOY_PRIME_URL);
  const adapter = adapters.find((item) => item.detect(host)) || customAdapter(host);
  const provider = adapter?.id || (host ? "custom" : "self-hosted");
  const priorityConfig = process.env.TGO_HOST_PRIORITY;
  let priority = adapter?.defaultPriority ?? 100;
  if (priorityConfig) {
    try {
      const priorities = JSON.parse(priorityConfig) as Record<string, number>;
      if (Number.isFinite(priorities[provider])) priority = priorities[provider];
    } catch {
      // Invalid optional preference config must not break site rendering.
    }
  }
  return {
    provider,
    canonicalHost: adapter ? adapter.canonicalHost(host) : host,
    isManagedRuntime: Boolean(adapter),
    priority,
  };
}

export function getHostingProviderOrder(): string[] {
  // Preserve the founder's deployment preference. Future providers are
  // appended after the three current hosts unless explicitly registered
  // with a lower operational priority by the platform owner.
  const defaults = ["vercel", "render", "netlify"];
  try {
    const configured = JSON.parse(process.env.TGO_HOST_PRIORITY_ORDER || "[]");
    if (!Array.isArray(configured)) return defaults;
    const futureProviders = configured
      .filter((item): item is string => typeof item === "string" && Boolean(item.trim()))
      .map((item) => item.trim())
      .filter((item) => !defaults.includes(item));
    return [...defaults, ...new Set(futureProviders)];
  } catch {
    return defaults;
  }
}
