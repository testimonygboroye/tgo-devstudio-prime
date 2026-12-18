import { describe, expect, it } from "@jest/globals";
import { buildPublishedPricingAnswer, PUBLISHED_PRICING_REQUESTS } from "../published-pricing";

const catalogue = [
  { name: "Custom Business Website", packages: [{ name: "Launch", price: 1500000, currency: "NGN", billingModel: "fixed", features: ["Responsive website", "CMS setup"] }] },
  { name: "Custom Web Application", packages: [{ name: "Application MVP", price: 3500000, currency: "NGN", billingModel: "fixed", features: ["Core workflows"] }] },
  { name: "AI Solutions & Intelligent Automation", packages: [{ name: "Knowledge Assistant", price: 1200000, currency: "NGN", billingModel: "monthly", features: ["Knowledge retrieval"] }] },
  { name: "Software Maintenance & Managed Support", packages: [{ name: "Essential Care", price: 150000, currency: "NGN", billingModel: "monthly", features: ["Monitoring"] }] },
];

describe("published catalogue pricing answers", () => {
  it("quotes only exact enabled catalogue records with their billing periods and inclusions", () => {
    const result = buildPublishedPricingAnswer(catalogue);

    expect(result.matched).toHaveLength(4);
    expect(result.missing).toHaveLength(0);
    expect(result.answer).toContain("Launch: ₦1,500,000 one-time");
    expect(result.answer).toContain("Application MVP: ₦3,500,000 one-time");
    expect(result.answer).toContain("Knowledge Assistant: ₦1,200,000 per month");
    expect(result.answer).toContain("Essential Care: ₦150,000 per month");
    expect(result.answer).toContain("Includes: Responsive website; CMS setup");
  });

  it("discloses missing package records instead of inventing or asking an LLM to estimate", () => {
    const result = buildPublishedPricingAnswer(catalogue.slice(0, 2));

    expect(result.matched).toHaveLength(2);
    expect(result.missing).toHaveLength(2);
    expect(result.answer).toContain("Launch: ₦1,500,000");
    expect(result.answer).toContain("AI Solutions & Intelligent Automation — Knowledge Assistant");
    expect(result.answer).toContain("Software Maintenance & Managed Support — Essential Care");
    expect(result.answer).toContain("no price has been estimated");
    expect(result.answer).not.toContain("₦1,200,000");
    expect(result.answer).not.toContain("₦150,000");
  });

  it("returns an explicit unavailable message when no requested prices are published", () => {
    const result = buildPublishedPricingAnswer([]);

    expect(result.matched).toHaveLength(0);
    expect(result.missing).toEqual(PUBLISHED_PRICING_REQUESTS);
    expect(result.answer).toContain("couldn't confirm any of the requested prices");
    expect(result.answer).toContain("scoped quotation");
    expect(result.answer).not.toMatch(/₦[\d,]+/);
  });

  it("falls back to NGN formatting for an invalid currency code", () => {
    const result = buildPublishedPricingAnswer([
      { name: "Custom Business Website", packages: [{ name: "Launch", price: 1500000, currency: "INVALID", billingModel: "fixed" }] },
    ], [PUBLISHED_PRICING_REQUESTS[0]]);

    expect(result.answer).toContain("₦1,500,000");
  });

  it("does not quote zero, negative or non-finite prices", () => {
    const result = buildPublishedPricingAnswer([
      { name: "Custom Business Website", packages: [{ name: "Launch", price: 0, currency: "NGN", billingModel: "fixed" }] },
    ], [PUBLISHED_PRICING_REQUESTS[0]]);

    expect(result.matched).toHaveLength(0);
    expect(result.missing).toHaveLength(1);
    expect(result.answer).not.toMatch(/₦[\d,]+/);
  });
});
