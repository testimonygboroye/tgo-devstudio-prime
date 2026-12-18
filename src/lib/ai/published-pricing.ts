export interface PublishedPricingPackage {
  name: string;
  price: number;
  currency: string;
  billingModel: string;
  features?: string[];
}

export interface PublishedPricingService {
  name: string;
  packages?: PublishedPricingPackage[];
}

export interface RequestedPublishedPackage {
  service: string;
  packageName: string;
}

export const PUBLISHED_PRICING_REQUESTS: readonly RequestedPublishedPackage[] = Object.freeze([
  { service: "Custom Business Website", packageName: "Launch" },
  { service: "Custom Web Application", packageName: "Application MVP" },
  { service: "AI Solutions & Intelligent Automation", packageName: "Knowledge Assistant" },
  { service: "Software Maintenance & Managed Support", packageName: "Essential Care" },
]);

function formatMoney(value: number, currency: string): string {
  const code = /^[A-Z]{3}$/.test(String(currency || "").trim().toUpperCase())
    ? String(currency).trim().toUpperCase()
    : "NGN";
  try {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: code,
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 }).format(value) + " " + code;
  }
}

function billingPeriod(model: string): string {
  if (model === "monthly") return " per month";
  if (model === "hourly") return " per hour";
  if (model === "custom") return " (scoped quotation)";
  return " one-time";
}

/**
 * Resolve public price questions only from enabled published catalogue records.
 * Missing records are disclosed explicitly; callers must not fall through to an
 * LLM for prices that the published catalogue cannot substantiate.
 */
export function buildPublishedPricingAnswer(
  services: readonly PublishedPricingService[],
  requested: readonly RequestedPublishedPackage[] = PUBLISHED_PRICING_REQUESTS,
): { answer: string; matched: RequestedPublishedPackage[]; missing: RequestedPublishedPackage[] } {
  const matched: RequestedPublishedPackage[] = [];
  const lines: string[] = [];

  for (const item of requested) {
    const service = services.find(entry => entry.name.trim().toLowerCase() === item.service.toLowerCase());
    const pkg = service?.packages?.find(entry => entry.name.trim().toLowerCase() === item.packageName.toLowerCase());
    const price = Number(pkg?.price);
    if (!service || !pkg || !Number.isFinite(price) || price <= 0) continue;

    matched.push(item);
    const inclusions = (pkg.features || [])
      .filter(feature => typeof feature === "string" && feature.trim())
      .slice(0, 4)
      .map(feature => feature.trim().slice(0, 180));
    lines.push(
      service.name + " — " + pkg.name + ": " + formatMoney(price, pkg.currency) + billingPeriod(pkg.billingModel) +
      (inclusions.length ? "\nIncludes: " + inclusions.join("; ") : ""),
    );
  }

  const missing = requested.filter(item => !matched.some(match =>
    match.service === item.service && match.packageName === item.packageName,
  ));
  let answer = matched.length
    ? "Published catalogue lookup — these are the current prices stored in TGO DevStudio's published service catalogue:\n\n" + lines.join("\n\n")
    : "I couldn't confirm any of the requested prices from the current published catalogue.";

  if (missing.length) {
    answer += (matched.length ? "\n\n" : " ") +
      "The following requested packages do not currently have enabled published price records: " +
      missing.map(item => item.service + " — " + item.packageName).join("; ") +
      ". Please request a scoped quotation; no price has been estimated.";
  } else {
    answer += "\n\nPrices are retrieved directly from the published catalogue; the final scope and any optional add-ons are confirmed before an order is placed.";
  }

  return { answer: answer.slice(0, 8000), matched, missing };
}
