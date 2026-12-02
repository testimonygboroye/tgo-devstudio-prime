import { catalogueSlug, serviceCategorySlug } from "../catalogue-slugs";

describe("commercial catalogue slug consistency", () => {
  it("normalises labels into stable URL slugs", () => {
    expect(catalogueSlug("Software & Digital Product Engineering")).toBe("software-digital-product-engineering");
    expect(catalogueSlug("  AI, Automation & Data  ")).toBe("ai-automation-data");
  });

    expect(serviceCategorySlug({ category: "AI Solutions & Automation" })).toBe("ai-solutions-automation");
    expect(serviceCategorySlug({ category: "AI Solutions", categorySlug: "intelligent-systems" })).toBe("intelligent-systems");
  });

  it("provides a safe slug for blank labels", () => {
    expect(catalogueSlug("   ")).toBe("uncategorized");
  });
});
