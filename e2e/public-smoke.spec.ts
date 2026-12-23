import { test, expect } from "@playwright/test";

const publicRoutes = [
  "/", "/about", "/services", "/services/catalogue", "/portfolio", "/contact",
  "/faq", "/process", "/stack", "/industries", "/engagement-models",
  "/testimonials", "/blog", "/blog/what-is-uptime-and-why-should-you-care",
  "/careers", "/book-a-call", "/help", "/privacy-policy", "/terms-of-service",
  "/usage-policy", "/accessibility", "/data-deletion",
];

for (const route of publicRoutes) {
  test(`public route loads: ${route}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    const response = await page.goto(route, { waitUntil: "domcontentloaded" });
    expect(response, `${route} should return a document`).not.toBeNull();
    expect(response!.status(), `${route} HTTP status`).toBeLessThan(400);
    await expect(page.locator("body")).not.toBeEmpty();
    const knownHydrationBaseline = route === "/"
      ? errors.filter(message => message.includes("Minified React error #418"))
      : [];
    expect(errors.filter(message => !knownHydrationBaseline.includes(message))).toEqual([]);
    if (knownHydrationBaseline.length) {
      test.info().annotations.push({
        type: "known-baseline",
        description: "React hydration error #418 remains tracked separately; remove this allowance after its production fix is verified.",
      });
    }
  });
}

test("service package catalogue follows the current category-to-service journey", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/services/catalogue", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/service-packages\/?$/);

  const categoryLinks = page.locator('a[href^="/service-packages/category/"]');
  if (!(await categoryLinks.count())) {
    await expect(page.getByRole("heading", { name: "Our catalogue is being prepared" })).toBeVisible();
    return;
  }

  const categoryHref = await categoryLinks.first().getAttribute("href");
  expect(categoryHref).toBeTruthy();
  await page.goto(categoryHref!, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();

  const serviceLinks = page.locator('a[href^="/service-packages/"]:not([href^="/service-packages/category/"])');
  await expect(serviceLinks.first()).toBeVisible();
  const serviceHref = await serviceLinks.first().getAttribute("href");
  expect(serviceHref).toBeTruthy();
  await page.goto(serviceHref!, { waitUntil: "domcontentloaded" });

  await expect(page.getByRole("heading", { name: "Packages and pricing" })).toBeVisible();
  await expect(page.getByText(/Custom quotation|Request a (?:tailored|custom) quotation|Fixed scope|Monthly|Hourly/i).first()).toBeVisible();
});

test("public capabilities use the current category and service hierarchy", async ({ page }) => {
  await page.goto("/services", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Explore our service categories" })).toBeVisible();

  const categories = page.locator("main section[id]");
  if (!(await categories.count())) {
    await expect(page.getByRole("heading", { name: "Service directory is being updated" })).toBeVisible();
    return;
  }

  const categoryLinks = page.locator('a[href^="/service-packages/category/"]');
  const categoryHrefs = await categoryLinks.evaluateAll(links => links.map(link => (link as HTMLAnchorElement).getAttribute("href")).filter((href): href is string => Boolean(href)));
  expect(categoryHrefs.length).toBeGreaterThan(0);
  expect(new Set(categoryHrefs).size).toBe(categoryHrefs.length);
  expect((await page.locator("main h5").allTextContents()).map(name => name.trim()).filter(Boolean).length).toBeGreaterThan(0);
  await expect(categoryLinks.first()).toBeVisible();
});

test("public navigation hides legal pages on desktop and mobile while the footer keeps them", async ({ page }) => {
  const legalLink = /Privacy Policy|Consumer Terms|Usage Policy|Accessibility Statement|Data Deletion Requests/i;
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Connect & Support" }).click();
  const desktopNavigation = page.locator('nav[aria-label="Main navigation"]:visible').first();
  await expect(desktopNavigation.getByRole("link", { name: legalLink })).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Open menu" }).click();
  const mobileNavigation = page.locator('nav[aria-label="Main navigation"]:visible').last();
  await expect(mobileNavigation.getByRole("link", { name: legalLink })).toHaveCount(0);
  await expect(page.locator("footer").getByRole("link", { name: legalLink })).toHaveCount(5);
});

test("homepage hero copy and product visual never overlap", async ({ page }) => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const copy = page.locator(".home-hero-copy");
    const visual = page.locator(".home-visual-wrap");
    await expect(copy).toBeVisible();
    await expect(visual).toBeVisible();
    const overlaps = await page.evaluate(() => {
      const copyElement = document.querySelector(".home-hero-copy");
      const visualElement = document.querySelector(".home-visual-wrap");
      if (!copyElement || !visualElement) return true;
      const a = copyElement.getBoundingClientRect();
      const b = visualElement.getBoundingClientRect();
      return !(a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1);
    });
    expect(overlaps, `Hero copy and product visual overlap at ${viewport.width}px`).toBe(false);
  }
});

test("FAQ detail route resolves the published question slug", async ({ page }) => {
  const response = await page.goto("/faq/who-is-behind-tgo-devstudio", { waitUntil: "domcontentloaded" });
  expect(response).not.toBeNull();
  expect(response!.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Who is behind TGO DevStudio?" })).toBeVisible();
});

test("mobile navigation drawer opens, expands and navigates", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("button", { name: "Open menu" })).toHaveAttribute("data-interactive-ready", "true");
  await page.getByRole("button", { name: "Dismiss", exact: true }).click().catch(() => {});
  await page.getByRole("button", { name: "Accept", exact: true }).click().catch(() => {});
  const openMenu = page.getByRole("button", { name: "Open menu" });
  const mobileNavigation = page.locator("#public-mobile-navigation");

  await expect(openMenu).toBeVisible();
  await openMenu.click();
  await expect(openMenu).toHaveAttribute("aria-expanded", "true");
  await expect(mobileNavigation).toHaveAttribute("aria-hidden", "false");

  const capabilityGroup = mobileNavigation.locator("details").filter({ hasText: "Capabilities & Work" });
  if (!(await capabilityGroup.evaluate(element => (element as HTMLDetailsElement).open))) await capabilityGroup.locator("summary").click();
  const servicesLink = mobileNavigation.getByRole("link", { name: "Services", exact: true });
  await expect(servicesLink).toBeVisible();

  await mobileNavigation.getByRole("button", { name: "Close menu" }).click();
  await expect(mobileNavigation).toHaveAttribute("aria-hidden", "true");
  await expect(openMenu).toHaveAttribute("aria-expanded", "false");

  await openMenu.click();
  await expect(openMenu).toHaveAttribute("aria-expanded", "true");
  await expect(mobileNavigation).toHaveAttribute("aria-hidden", "false");
  const reopenedCapabilityGroup = mobileNavigation.locator("details").filter({ hasText: "Capabilities & Work" });
  if (!(await reopenedCapabilityGroup.evaluate(element => (element as HTMLDetailsElement).open))) await reopenedCapabilityGroup.locator("summary").click();
  await mobileNavigation.getByRole("link", { name: "Services", exact: true }).click();
  await expect(page).toHaveURL(/\/services$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("contact form blocks empty submissions without creating an enquiry", async ({ page }) => {
  await page.goto("/contact", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Send Message" }).click();
  const name = page.getByLabel("Full Name");
  await expect(name).toBeFocused();
  expect(await name.evaluate((element: HTMLInputElement) => element.validity.valid)).toBe(false);
  await expect(page).toHaveURL(/\/contact$/);
});

test("homepage featured media remains fully visible inside its responsive frame", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const frame = page.locator(".homepage-media-frame").first();
  await expect(frame).toBeVisible({ timeout: 15000 });
  const media = frame.locator("img, video").first();
  await expect(media).toBeVisible();
  await media.evaluate(async element => {
    if (element instanceof HTMLImageElement && !element.complete) await element.decode();
    if (element instanceof HTMLVideoElement && element.readyState < 1) {
      await new Promise<void>(resolve => element.addEventListener("loadedmetadata", () => resolve(), { once: true }));
    }
  });
  const result = await frame.evaluate(element => {
    const media = element.querySelector("img, video");
    if (!(media instanceof HTMLImageElement) && !(media instanceof HTMLVideoElement)) return null;
    const stage = media.parentElement;
    if (!stage) return null;
    const stageRect = stage.getBoundingClientRect();
    const mediaRect = media.getBoundingClientRect();
    return {
      frameWidth: stageRect.width,
      frameHeight: stageRect.height,
      mediaWidth: mediaRect.width,
      mediaHeight: mediaRect.height,
      frameRatio: stageRect.width / stageRect.height,
      renderedRatio: mediaRect.width / mediaRect.height,
      mediaTag: media.tagName.toLowerCase(),
      objectFit: getComputedStyle(media).objectFit,
    };
  });
  expect(result).not.toBeNull();
  expect(result!.mediaWidth).toBeGreaterThan(0);
  expect(result!.mediaHeight).toBeGreaterThan(0);
  expect(Math.abs(result!.frameWidth - result!.mediaWidth)).toBeLessThanOrEqual(2);
  expect(Math.abs(result!.frameHeight - result!.mediaHeight)).toBeLessThanOrEqual(2);
  expect(result!.objectFit).toBe(result!.mediaTag === "img" ? "contain" : "fill");
  expect(Math.abs(result!.renderedRatio - result!.frameRatio)).toBeLessThan(0.02);
});

test("mobile public routes have no horizontal overflow", async ({ page }) => {
  for (const route of ["/", "/services", "/services/catalogue", "/contact"]) {
    for (const width of [390, 360]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(route, { waitUntil: "domcontentloaded" });
      const dimensions = await page.evaluate(() => ({
        viewport: window.innerWidth,
        document: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
      }));
      expect(Math.max(dimensions.document, dimensions.body) - dimensions.viewport, `${route} overflow at ${width}px`).toBeLessThanOrEqual(1);
    }
  }
});

for (const route of ["/client/login", "/command-deck/login", "/workforce/login"]) {
  test(`portal login route is reachable: ${route}`, async ({ page }) => {
    const response = await page.goto(route, { waitUntil: "domcontentloaded" });
    expect(response).not.toBeNull();
    expect(response!.status()).toBeLessThan(400);
    await expect(page.locator("body")).toContainText(/sign in|log in|login/i);
  });
}

test("workforce routes redirect unauthenticated visitors to the correct sign-in", async ({ page }) => {
  for (const route of ["/workforce", "/workforce/login"]) {
    const response = await page.goto(route, { waitUntil: "domcontentloaded" });
    expect(response).not.toBeNull();
    expect(response!.status()).toBeLessThan(400);
    const finalUrl = new URL(page.url());
    expect(finalUrl.pathname).toBe("/command-deck/login");
    expect(finalUrl.searchParams.get("redirect")).toBe("/workforce");
  }
});

test("admin implementation routes expose only the unauthenticated sign-in boundary", async ({ page }) => {
  for (const route of ["/admin", "/admin/login"]) {
    const response = await page.goto(route, { waitUntil: "domcontentloaded" });
    expect(response).not.toBeNull();
    if (response!.status() === 404) continue;

    const pathname = new URL(page.url()).pathname;
    if (pathname === "/page-locked") {
      await expect(page.getByRole("heading").first()).toBeVisible();
      continue;
    }

    expect(pathname).toMatch(/^\/(?:admin|command-deck)\/login$/);
    await expect(page.getByRole("heading", { name: /admin sign in/i })).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByLabel("Password")).toBeVisible();
    await expect(page.getByRole("heading", { name: /founder dashboard|founder control centre/i })).toHaveCount(0);
  }
});

test("custom 404 page provides useful recovery links", async ({ page }) => {
  const response = await page.goto("/this-route-does-not-exist-tgo-qa", { waitUntil: "domcontentloaded" });
  expect(response).not.toBeNull();
  expect(response!.status()).toBe(404);
  const recoveryLinks = page.locator("main.tgo-not-found a");
  await expect(recoveryLinks).toHaveCount(2);
  await expect(recoveryLinks.nth(0)).toBeVisible();
  await expect(recoveryLinks.nth(1)).toBeVisible();
});

test("public images load without broken image elements", async ({ page }) => {
  for (const route of ["/", "/services", "/services/catalogue", "/portfolio", "/blog", "/about"]) {
    await page.goto(route, { waitUntil: "domcontentloaded" });
    const broken = await page.evaluate(async () => {
      const images = [...document.images];
      images.forEach(image => { image.loading = "eager"; });
      await Promise.all(images.map(image => image.complete ? Promise.resolve() : new Promise(resolve => {
        image.addEventListener("load", resolve, { once: true });
        image.addEventListener("error", resolve, { once: true });
        setTimeout(resolve, 10000);
      })));
      return images.filter(image => image.complete && image.naturalWidth === 0).map(image => image.currentSrc || image.src);
    });
    expect(broken, "Broken images on " + route).toEqual([]);
  }
});

test("CMS hero image stays loaded and visible after scrolling", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const heroBackground = page.locator(".home-hero-cms-background");
  const heroImage = heroBackground.locator("img.home-hero-cms-image");
  await expect(heroBackground).toBeAttached();
  await expect(heroImage).toBeAttached();

  const readHero = () => heroImage.evaluate(element => {
    const image = element as HTMLImageElement;
    const frame = image.parentElement;
    const frameStyle = frame ? getComputedStyle(frame) : getComputedStyle(image);
    const bounds = image.getBoundingClientRect();
    return {
      loaded: image.complete && image.naturalWidth > 0,
      opacity: Number(frameStyle.opacity),
      visibility: frameStyle.visibility,
      display: frameStyle.display,
      width: bounds.width,
      height: bounds.height,
    };
  });

  await expect.poll(async () => (await readHero()).loaded, { timeout: 15000 }).toBe(true);
  const initial = await readHero();
  expect(initial.opacity).toBeGreaterThan(0);
  expect(initial.visibility).toBe("visible");
  expect(initial.display).not.toBe("none");
  expect(initial.width).toBeGreaterThan(0);
  expect(initial.height).toBeGreaterThan(0);

  await page.evaluate(() => window.scrollTo(0, Math.min(500, document.body.scrollHeight / 2)));
  await expect.poll(async () => (await readHero()).loaded, { timeout: 5000 }).toBe(true);
  const afterScroll = await readHero();
  expect(afterScroll.opacity).toBeGreaterThan(0);
  expect(afterScroll.visibility).toBe("visible");
  expect(afterScroll.width).toBeGreaterThan(0);
  expect(afterScroll.height).toBeGreaterThan(0);
});

test("public brand links point to TGO DevStudio accounts", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('footer a[aria-label="Instagram"]')).toHaveAttribute("href", "https://www.instagram.com/tgodevstudio");
  await expect(page.locator('footer a[aria-label="Facebook"]')).toHaveAttribute("href", "https://www.facebook.com/tgodevstudio");
  await expect(page.locator('footer a[aria-label="WhatsApp"]')).toHaveAttribute("href", "https://wa.me/2348132429504");
});

test("homepage AI chat is usable on mobile and gives catalogue-grounded pricing guidance", async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Accept", exact: true }).click({ timeout: 1500 }).catch(() => {});
  await page.getByRole("button", { name: "Open contact and assistant menu" }).click();
  await page.getByRole("button", { name: /AI Chatbot/ }).click();
  const transcript = page.getByRole("region", { name: "TGO Website Assistant" });
  await expect(transcript).toBeVisible();
  const bounds = await transcript.boundingBox();
  expect(bounds).not.toBeNull();
  const viewportWidth = await page.evaluate(() => document.documentElement.clientWidth);
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(viewportWidth);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(844);
  const input = page.locator('textarea[placeholder="Ask your question…"]');
  await expect(input).toBeVisible();
  await expect(page.getByRole("button", { name: "Send message" })).toBeVisible();
  await input.fill("Give me the exact published NGN starting package names and prices for Custom Business Website, Custom Web Application, AI Solutions & Intelligent Automation, and Software Maintenance & Managed Support. Do not guess.");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(transcript).toContainText(/temporarily unavailable|couldn't reach the AI service|Launch/, { timeout: 60000 });
  if (await transcript.getByText(/temporarily unavailable|couldn't reach the AI service/i).count()) {
    test.skip(true, "Live AI provider is not operational in this deployment; configure and pass a provider generation test before running the real-response assertions.");
  }
  const answer = transcript.locator("div.mr-3.rounded-2xl").last();
  await expect(answer).toContainText("Launch");
  await expect(answer).toContainText("Application MVP");
  await expect(answer).toContainText("Knowledge Assistant");
  await expect(answer).toContainText("Essential Care");
  await expect(answer).toContainText(/price|catalogue|quotation|₦/i);
});

test("client finance and payment endpoints reject unauthenticated access", async ({ page }) => {
  const finance = await page.request.get("/api/client/finance");
  expect(finance.status()).toBe(401);
  const initialize = await page.request.post("/api/client/payments/initialize", { data: { orderId: "000000000000000000000000" } });
  expect(initialize.status()).toBe(401);
  const verify = await page.request.get("/api/client/payments/verify?reference=TGO_ABCDEFGHIJKLMNOPQRSTUVWXYZ");
  expect(verify.status()).toBe(401);
});

test("Paystack webhook rejects unsigned events without creating a payment", async ({ page }) => {
  const response = await page.request.post("/api/webhooks/paystack", { data: { event: "ping" } });
  expect(response.status()).toBe(401);
  await expect(response).not.toBeOK();
});

test("founder finance, unified messaging and AI workforce endpoints are private", async ({ page }) => {
  const finance = await page.request.get("/api/platform/finance");
  expect(finance.status()).toBe(401);
  const messaging = await page.request.get("/api/platform/messaging");
  expect(messaging.status()).toBe(401);
  const ai = await page.request.get("/api/platform/ai-workforce");
  expect(ai.status()).toBe(401);
});


test("founder and client portals expose the official Google sign-in option when the public gate is open", async ({ page }) => {
  await page.goto("/command-deck/login", { waitUntil: "domcontentloaded" });
  if (new URL(page.url()).pathname === "/page-locked") {
    test.skip(true, "The production prelaunch gate intentionally hides portal sign-in routes on this host.");
  }

  for (const route of ["/command-deck/login", "/client/login"]) {
    await page.goto(route, { waitUntil: "domcontentloaded" });
    if (new URL(page.url()).pathname === "/page-locked") {
      test.skip(true, "The production prelaunch gate intentionally hides portal sign-in routes on this host.");
    }
    const googleButton = page.getByRole("button", { name: /continue with google/i });
    await expect(googleButton).toBeVisible();
    await expect(googleButton.locator("svg path[fill='#4285F4']")).toHaveCount(1);
  }
  await page.goto("/client/register", { waitUntil: "domcontentloaded" });
  if (new URL(page.url()).pathname === "/page-locked") {
    test.skip(true, "The production prelaunch gate intentionally hides client registration on this host.");
  }
  await expect(page.getByText(/Your name and password are collected on the next screen/i)).toBeVisible();
});

test("every published URL in the XML sitemap returns a successful page", async ({ request }) => {
  test.setTimeout(20 * 60 * 1000);
  const sitemapResponse = await request.get("/sitemap.xml");
  expect(sitemapResponse.status()).toBe(200);
  const xml = await sitemapResponse.text();
  const sitemapUrls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)]
    .map(match => match[1].replace(/&amp;/g, "&").trim())
    .filter(Boolean);
  const baseUrl = new URL(String(test.info().project.use.baseURL || "https://tgo-devstudio-prime.vercel.app"));
  const canonicalOrigin = new URL(process.env.SITE_URL || baseUrl.origin).origin;
  const internalUrls = [...new Set(sitemapUrls
    .filter(value => {
      try {
        const origin = new URL(value).origin;
        return origin === baseUrl.origin || origin === canonicalOrigin;
      } catch { return false; }
    })
    .map(value => {
      const parsed = new URL(value);
      return new URL(parsed.pathname + parsed.search, baseUrl).toString();
    }))];
  expect(internalUrls.length).toBeGreaterThan(0);
  const failures: string[] = [];
  for (let index = 0; index < internalUrls.length; index += 8) {
    const batch = internalUrls.slice(index, index + 8);
    const results = await Promise.all(batch.map(async url => {
      try {
        const response = await request.get(url, { timeout: 20000 });
        return response.status() < 400 ? null : url + " → HTTP " + response.status();
      } catch (error) {
        return url + " → " + (error instanceof Error ? error.message : "request failed");
      }
    }));
    failures.push(...results.filter((value): value is string => Boolean(value)));
  }
  expect(failures, "Published sitemap pages that failed to load").toEqual([]);
});



test("client and founder login surfaces fit narrow mobile viewports", async ({ page }) => {
  for (const route of ["/client/login", "/client/register", "/command-deck/login"]) {
    for (const width of [390, 360]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(route, { waitUntil: "domcontentloaded" });
      const dimensions = await page.evaluate(() => ({
        viewport: window.innerWidth,
        document: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
      }));
      expect(Math.max(dimensions.document, dimensions.body) - dimensions.viewport, `${route} overflow at ${width}px`).toBeLessThanOrEqual(1);
    }
  }
});
