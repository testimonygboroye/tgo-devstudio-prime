export function catalogueSlug(value: unknown): string {
  return String(value ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "uncategorized";
}


export function serviceCategorySlug(service: { categorySlug?: unknown; category?: unknown }): string {
  return String(service.categorySlug ?? "").trim() || catalogueSlug(service.category);
}
