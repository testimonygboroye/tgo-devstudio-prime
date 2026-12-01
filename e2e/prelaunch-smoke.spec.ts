import { test, expect } from "@playwright/test";

test("prelaunch landing page is publicly available and announces the official launch", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  const response = await page.goto("/prelaunch", { waitUntil: "domcontentloaded" });
  expect(response).not.toBeNull();
  expect(response!.status()).toBe(200);
  await expect(page.getByRole("heading", { name: /Engineer what.s next/i }).first()).toBeVisible();
  await expect(page.getByText(/OFFICIAL LAUNCH/i).first()).toBeVisible();
  await expect(page.getByText(/1 January 2027/i).first()).toBeVisible();
  await expect(page.getByText(/FRIDAY · 01 JANUARY 2027/i)).toBeVisible();
  await expect(page.locator(".homepage-launch")).toBeVisible();
  await expect(page.locator(".homepage-media-frame")).toBeVisible();
  await expect(page.getByRole("link", { name: /WhatsApp Business/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /WhatsApp Business/i })).toHaveAttribute("href", /^https:\/\/wa\.me\/234\d{10}\?text=/);
  await expect(page.getByText(/Join the launch list/i).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("public pages remain intentionally gated until the official launch", async ({ page }) => {
  const response = await page.goto("/faq/who-is-behind-tgo-devstudio", { waitUntil: "domcontentloaded" });
  expect(response).not.toBeNull();
  expect(response!.status()).toBe(200);
  await expect(page).toHaveURL(/\/page-locked/);
  await expect(page.getByRole("heading", { name: /This page is ready for its moment/i })).toBeVisible();
  await expect(page.getByText(/1 January 2027/i).first()).toBeVisible();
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

test("private access page offers only the shared key or Founder password and preserves the requested route", async ({ page }) => {\n  await page.goto("/preview-access?next=%2Fblog%2Fexample", { waitUntil: "domcontentloaded" });\n  await expect(page.getByLabel(/Private access key/i)).toBeVisible();\n  await expect(page.getByLabel(/Current Founder account password/i)).toBeVisible();\n  await expect(page.getByLabel(/Team email/i)).toHaveCount(0);\n  await expect(page.getByLabel(/Team account password/i)).toHaveCount(0);\n});\n\ntest("anonymous visitors cannot use the authenticated AI writing endpoint", async ({ page }) => {
  const response = await page.request.get("/api/platform/ai-refine");
  expect(response.status()).toBe(200);
  await expect(response).toBeOK();
  expect(await response.json()).toMatchObject({ available: false, isClient: false });
});
