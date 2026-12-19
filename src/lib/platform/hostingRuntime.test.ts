import { getHostingProviderOrder, getHostingRuntime } from "./hostingRuntime";

describe("hosting provider precedence", () => {
  const original = {
    hostingAdapters: process.env.TGO_HOSTING_ADAPTERS,
    canonicalHost: process.env.TGO_CANONICAL_HOST,
    vercelUrl: process.env.VERCEL_URL,
    renderHost: process.env.RENDER_EXTERNAL_HOSTNAME,
    netlifyUrl: process.env.URL,
  };

  afterEach(() => {
    if (original.hostingAdapters === undefined) delete process.env.TGO_HOSTING_ADAPTERS;
    else process.env.TGO_HOSTING_ADAPTERS = original.hostingAdapters;
    if (original.canonicalHost === undefined) delete process.env.TGO_CANONICAL_HOST;
    else process.env.TGO_CANONICAL_HOST = original.canonicalHost;
    if (original.vercelUrl === undefined) delete process.env.VERCEL_URL;
    else process.env.VERCEL_URL = original.vercelUrl;
    if (original.renderHost === undefined) delete process.env.RENDER_EXTERNAL_HOSTNAME;
    else process.env.RENDER_EXTERNAL_HOSTNAME = original.renderHost;
    if (original.netlifyUrl === undefined) delete process.env.URL;
    else process.env.URL = original.netlifyUrl;
  });

  it("keeps Vercel ahead of a future adapter claiming the same hostname", () => {
    process.env.VERCEL_URL = "tgo-devstudio-prime.vercel.app";
    process.env.TGO_HOSTING_ADAPTERS = JSON.stringify([
      { id: "future-provider", domains: ["vercel.app"], canonicalHost: "custom.example", priority: 0 },
    ]);
    expect(getHostingRuntime().provider).toBe("vercel");
  });

  it("keeps Render and Netlify identifiable while allowing future custom hosts", () => {
    delete process.env.VERCEL_URL;
    process.env.RENDER_EXTERNAL_HOSTNAME = "tgo-devstudio-prime.onrender.com";
    expect(getHostingRuntime().provider).toBe("render");

    delete process.env.RENDER_EXTERNAL_HOSTNAME;
    process.env.URL = "tgo-devstudio-prime.netlify.app";
    expect(getHostingRuntime().provider).toBe("netlify");

    delete process.env.URL;
    process.env.TGO_CANONICAL_HOST = "portal.future-host.example";
    process.env.TGO_HOSTING_ADAPTERS = JSON.stringify([
      { id: "future-provider", domains: ["future-host.example"], canonicalHost: "future-host.example" },
    ]);
    expect(getHostingRuntime().provider).toBe("future-provider");
  });

  it("keeps the requested operational hosting order", () => {
    expect(getHostingProviderOrder().slice(0, 3)).toEqual(["vercel", "render", "netlify"]);
  });
});
