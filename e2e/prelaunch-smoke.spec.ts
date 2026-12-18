import { test, expect } from "@playwright/test";

test.setTimeout(30_000);

test("prelaunch landing page is publicly available and announces the official launch", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  const response = await page.goto("/prelaunch", { waitUntil: "domcontentloaded" });
  expect(response).not.toBeNull();
  expect(response!.status()).toBe(200);
  await expect(page.getByRole("heading", { name: /Engineer what.s next/i }).first()).toBeVisible();
  await expect(page.getByText(/OFFICIAL LAUNCH/i).first()).toBeVisible();
  await expect(page.getByText(/1 January 2027/i).first()).toBeVisible();
  await expect(page.getByText(/01 JANUARY 2027/i)).toBeVisible();
  await expect(page.locator(".homepage-launch")).toBeVisible();

  // Media is CMS-controlled and may intentionally be disabled while the
  // launch countdown remains enabled. Assert the active presentation rather
  // than requiring an unconfigured media item to exist in production data.
  const mediaFrame = page.locator(".homepage-media-frame");
  if (await mediaFrame.count()) {
    await expect(mediaFrame).toBeVisible();
    await expect(mediaFrame.locator("img, video").first()).toBeVisible();
  } else {
    await expect(page.locator(".homepage-countdown")).toBeVisible();
  }

  await expect(page.getByRole("link", { name: /WhatsApp Business/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /WhatsApp Business/i })).toHaveAttribute("href", /^https:\/\/wa\.me\/234\d{10}\?text=/);
  await expect(page.getByText(/Join the launch list/i).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("public pages follow the currently configured website access state", async ({ page }) => {
  const response = await page.goto("/faq/who-is-behind-tgo-devstudio", { waitUntil: "domcontentloaded" });
  expect(response).not.toBeNull();
  expect(response!.status()).toBe(200);

  // The Founder can deliberately lock or unlock the site from either host.
  // A production smoke test must verify the effective state, not assume the
  // database is locked and incorrectly fail when the Founder has unlocked it.
  if (new URL(page.url()).pathname === "/page-locked") {
    await expect(page.getByRole("heading", { name: /This page is ready for its moment/i })).toBeVisible();
    await expect(page.getByText(/1 January 2027/i).first()).toBeVisible();
  } else {
    await expect(page.locator("h1").first()).toBeVisible();
  }
});

test("prelaunch landing page fits narrow mobile screens without horizontal overflow", async ({ page }) => {
  for (const width of [390, 360]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/prelaunch", { waitUntil: "domcontentloaded" });
    const dimensions = await page.evaluate(() => ({
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
    }));
    expect(Math.max(dimensions.document, dimensions.body) - dimensions.viewport, `Prelaunch overflow at ${width}px`).toBeLessThanOrEqual(1);
  }
});

test("private access page offers only the shared key or Founder password and preserves the requested route", async ({ page }) => {
  await page.goto("/preview-access?next=%2Fblog%2Fexample", { waitUntil: "domcontentloaded" });
  await expect(page.getByLabel(/Private access key/i)).toBeVisible();
  await expect(page.getByLabel(/Current Founder account password/i)).toBeVisible();
  await expect(page.getByLabel(/Team email/i)).toHaveCount(0);
  await expect(page.getByLabel(/Team account password/i)).toHaveCount(0);
});

test("anonymous visitors cannot use the authenticated AI writing endpoint", async ({ page }) => {
  const response = await page.request.get("/api/platform/ai-refine");
  expect(response.status()).toBe(200);
  await expect(response).toBeOK();
  expect(await response.json()).toMatchObject({ available: false, isClient: false });
});
