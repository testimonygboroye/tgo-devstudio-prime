const SW_VERSION = "tgo-offline-v29";
const APP_CACHE = `${SW_VERSION}-app`;
const ASSET_CACHE = `${SW_VERSION}-public-assets`;
const OFFLINE_URL = "/offline.html";
const PRECACHE_URLS = ["/", OFFLINE_URL, "/manifest.json", "/favicon.png", "/logo.png", "/icons/icon-192x192.png", "/icons/notification-badge.png", "/images/illustrations/offline-signal.svg", "/images/illustrations/error-recovery.svg", "/images/illustrations/not-found.svg", "/images/illustrations/brand-fallback.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(APP_CACHE);
    await Promise.all(PRECACHE_URLS.map(async (path) => { try { const response = await fetch(new Request(path, { cache: "reload" })); if (response.ok) await cache.put(path, response); } catch { /* Optional missing assets must not block offline installation. */ } }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keep = new Set([APP_CACHE, ASSET_CACHE]);
    const names = await caches.keys();
    // Preserve the last-known-good offline homepage when rotating cache versions.
    const previousApp = names
      .filter((name) => /^tgo-offline-v[0-9]+-app$/.test(name) && name !== APP_CACHE)
      .sort((a, b) => Number(b.match(/v([0-9]+)/)?.[1] || 0) - Number(a.match(/v([0-9]+)/)?.[1] || 0))[0];
    if (previousApp) {
      const previous = await caches.open(previousApp);
      const cachedHome = await previous.match("/");
      if (cachedHome) { const current = await caches.open(APP_CACHE); await current.put("/", cachedHome); }
    }
    await Promise.all(names.filter((name) => name.startsWith("tgo-offline-") && !keep.has(name)).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

function isPrivatePath(pathname) {
  return /^\/(admin|api|auth|login|logout|register|account|member|members|client|portal|dashboard|checkout|payment|billing|settings|workspaces|workforce)(\/|$)/i.test(pathname);
}

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  await Promise.all(keys.slice(0, keys.length - maxEntries).map((key) => cache.delete(key)));
}

async function handleNavigation(request) {
  const url = new URL(request.url);
  try {
    const response = await fetch(request);
    // Keep a last-known-good copy of the public homepage only.
    if (response.ok && url.pathname === "/" && !url.search) {
      const cache = await caches.open(APP_CACHE);
      await cache.put("/", response.clone());
    }
    return response;
  } catch {
    // When the visitor explicitly returns home, use the last-known-good cached
    // public homepage instead of showing the offline screen again.
    if (url.pathname === "/" && !url.search) {
      const appCache = await caches.open(APP_CACHE);
      const cachedHome = await appCache.match("/");
      if (cachedHome) {
        const headers = new Headers(cachedHome.headers);
        headers.set("X-TGO-Offline", "1");
        headers.set("Cache-Control", "no-store");
        return new Response(cachedHome.body, { status: cachedHome.status, statusText: cachedHome.statusText, headers });
      }
    }
    // Always show the dedicated offline experience for other uncached destinations.
    const offlineUrl = new URL(OFFLINE_URL, self.location.origin);
    offlineUrl.searchParams.set("requested", url.pathname + url.search + url.hash);
    const offline = await caches.match(offlineUrl.pathname, { cacheName: APP_CACHE });
    if (offline) {
      const headers = new Headers(offline.headers);
      headers.set("X-TGO-Offline", "1");
      headers.set("Cache-Control", "no-store");
      return new Response(offline.body, { status: 200, headers });
    }
    // Never expose the browser network-error page. Prefer the full offline
    // document; this self-contained shell is the final safety net.
    const fallback = [
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#0A102A"><meta name="robots" content="noindex,nofollow"><title>You are offline | TGO DevStudio Prime</title>',
      '<style>*{box-sizing:border-box}html,body{min-height:100%;margin:0}body{display:grid;place-items:center;padding:24px;background:radial-gradient(ellipse at 10% 0%,rgba(91,46,232,.24),transparent 48%),linear-gradient(145deg,#0A102A,#101b35);color:#f7f9ff;font:16px/1.7 system-ui,sans-serif}main{width:min(100%,620px);padding:clamp(24px,6vw,44px);border:1px solid rgba(139,157,198,.22);border-radius:26px;background:rgba(13,20,42,.96)}.brand{font-weight:750;letter-spacing:.02em}.art{display:block;width:min(100%,220px);height:130px;margin:26px auto}.eyebrow{color:#2EC5F0;font-size:12px;font-weight:800;letter-spacing:.2em}h1{margin:8px 0;font-size:clamp(32px,7vw,48px);line-height:1.08;letter-spacing:-.04em}p{color:#b5c0d5}.actions{display:flex;gap:12px;flex-wrap:wrap;margin-top:24px}button,a{min-height:48px;padding:12px 20px;border:1px solid #34415f;border-radius:13px;color:#f7f9ff;background:#17213b;text-decoration:none;font:inherit;cursor:pointer}.primary{border:0;background:linear-gradient(110deg,#6b35ed,#22c5e8);color:#07101b;font-weight:700}</style></head><body>',
      '<main><div class="brand">TGO DevStudio Prime</div><svg class="art" viewBox="0 0 240 132" aria-hidden="true"><defs><linearGradient id="g" x1="35" y1="12" x2="205" y2="122"><stop stop-color="#8A5CF6"/><stop offset="1" stop-color="#22D3EE"/></linearGradient></defs><g fill="none" stroke="url(#g)" stroke-width="9" stroke-linecap="round"><path d="M35 42c47-42 123-42 170 0"/><path d="M67 70c29-26 77-26 106 0"/><path d="M99 98c12-11 30-11 42 0"/></g><path d="m70 13 100 108" stroke="#E9F3FF" stroke-width="10" stroke-linecap="round"/></svg><div class="eyebrow">CONNECTION INTERRUPTED</div><h1>You are offline.</h1><p>Your internet connection is unavailable right now. Your saved work remains safe. Reconnect and try again when you are ready.</p><div class="actions"><button class="primary" onclick="location.reload()">Try again ↗</button><a href="/">Go to homepage</a></div></main></body></html>'
    ].join("");
    return new Response(fallback, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-TGO-Offline": "1" } });
  }
}

async function handlePublicAsset(request) {
  const cache = await caches.open(ASSET_CACHE);
  try {
    const response = await fetch(request, { cache: "no-cache" });
    if (response && (response.ok || response.type === "opaque")) {
      await cache.put(request, response.clone());
      await trimCache(ASSET_CACHE, 150);
    }
    return response;
  } catch {
    // Offline documents are stored in APP_CACHE during installation. Check
    // both caches so their logo/illustrations remain available without a network.
    const cachedAsset = await cache.match(request);
    if (cachedAsset) return cachedAsset;
    const appCache = await caches.open(APP_CACHE);
    return (await appCache.match(request)) || Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(request));
    return;
  }
  if (isPrivatePath(url.pathname)) return;
  if (["image", "style", "script", "font"].includes(request.destination)) {
    event.respondWith(handlePublicAsset(request));
  }
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "TGO_SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("push", (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; }
  catch { payload = { title: "TGO DevStudio", body: event.data ? event.data.text() : "" }; }
  const title = typeof payload.title === "string" ? payload.title : "TGO DevStudio";
  const body = typeof payload.body === "string" ? payload.body : "You have a new admin notification.";
  const url = typeof payload.url === "string" && payload.url.startsWith("/") && !payload.url.startsWith("//") && !/[\\\\\\r\\n]/.test(payload.url) ? payload.url : "/command-deck";
  const tag = typeof payload.tag === "string" ? payload.tag : "tgo-admin-notification";
  const conversationId = typeof payload.conversationId === "string" ? payload.conversationId : "";
  const aiScope = typeof payload.aiScope === "string" ? payload.aiScope : "";
  event.waitUntil((async () => {
    if (aiScope) {
      const visibleClients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const checks = visibleClients.filter((client) => client.visibilityState === "visible").map((client) => new Promise((resolve) => {
        const channel = new MessageChannel();
        const timeout = setTimeout(() => resolve(false), 350);
        channel.port1.onmessage = (messageEvent) => {
          clearTimeout(timeout);
          resolve(Boolean(messageEvent.data && messageEvent.data.open === true && messageEvent.data.scope === aiScope));
          channel.port1.close();
        };
        try { client.postMessage({ type: "TGO_QUERY_AI_CHAT_OPEN" }, [channel.port2]); }
        catch { clearTimeout(timeout); resolve(false); }
      }));
      if ((await Promise.all(checks)).some(Boolean)) return;
    }
    if (conversationId) {
      const openClients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const isViewingConversation = openClients.some((client) =>
        client.visibilityState === "visible" &&
        client.url.includes("/messages") &&
        client.url.includes("conversationId=" + encodeURIComponent(conversationId))
      );
      if (isViewingConversation) return;
    }
    // Use the browser/Android notification channel's normal sound.
    // The web platform does not expose Android's native sound picker to websites.
    await self.registration.showNotification(title, {
      body,
      icon: "/icons/icon-192x192.png",
      badge: "/icons/notification-badge.svg",
      tag,
      data: { url, conversationId },
      renotify: false,
      vibrate: [100, 60, 100],
    });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const requestedTarget = event.notification.data?.url;
  const safePath = typeof requestedTarget === "string" && requestedTarget.startsWith("/") && !requestedTarget.startsWith("//") && !/[\\\\\\r\\n]/.test(requestedTarget)
    ? requestedTarget
    : "/command-deck";
  const targetUrl = new URL(safePath, self.location.origin);
  const target = targetUrl.origin === self.location.origin ? targetUrl.href : new URL("/command-deck", self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
    for (const client of clients) {
      if (client.url.startsWith(self.location.origin) && "focus" in client) {
        if ("navigate" in client) client.navigate(target);
        return client.focus();
      }
    }
    return self.clients.openWindow ? self.clients.openWindow(target) : undefined;
  }));
});
