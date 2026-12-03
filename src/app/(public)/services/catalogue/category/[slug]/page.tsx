import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, PackageCheck } from "lucide-react";
import { connectToDatabase } from "@/lib/db";
import CommercialService from "@/models/CommercialService";
import { serviceCategorySlug } from "@/lib/commercial/catalogue-slugs";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
type CataloguePackage = { enabled?: boolean; price?: number; currency?: string; billingModel?: string };
type CatalogueService = { _id: unknown; slug: string; name: string; category?: string; categorySlug?: string; subcategory?: string; currency?: string; summary?: string; packages?: CataloguePackage[] };
const money = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);

export default async function ServiceCategoryPage({ params }: Props) {
  const { slug } = await params;
  await connectToDatabase();
  const all = await CommercialService.find({ status: "published" }).sort({ subcategory: 1, name: 1 }).lean() as unknown as CatalogueService[];
  const services = all.filter((service) => serviceCategorySlug(service) === slug);
  if (!services.length) notFound();
  const category = String(services[0].category);
  return <main className="min-h-screen bg-[#080d20] px-4 py-12 text-white"><div className="mx-auto max-w-6xl">
    <Link href="/service-packages" className="inline-flex items-center gap-2 text-sm text-cyan-300"><ArrowLeft size={16}/> All service categories</Link>
    <header className="mt-10 max-w-3xl"><p className="text-xs font-bold uppercase tracking-[.22em] text-cyan-300">SERVICE CATEGORY</p><h1 className="mt-4 text-4xl font-bold">{category}</h1><p className="mt-3 text-slate-400">Browse the subcategories in this service family and open an individual service to review its scope, packages, deliverables and pricing.</p></header>
    <div className="mt-9 space-y-9">{Array.from(new Set(services.map((service) => service.subcategory || "General services"))).map((subcategory) => <section key={subcategory}><h2 className="mb-4 text-xl font-semibold">{subcategory}</h2><div className="grid gap-5 md:grid-cols-2">{services.filter((service) => (service.subcategory || "General services") === subcategory).map((service) => {
      const packages = (service.packages || []).filter((pkg) => pkg.enabled !== false && Number(pkg.price) > 0 && String(pkg.currency || service.currency || "USD").toUpperCase() === "USD");
      const lowestPackage = packages.sort((a, b) => Number(a.price) - Number(b.price))[0];
      const lowest = lowestPackage ? Number(lowestPackage.price) : 0;
      const priceLabel = lowestPackage ? `From ${money(lowest)}${lowestPackage.billingModel === "monthly" ? "/month" : ""} USD` : "Custom quotation";
      return <article key={String(service._id)} className="rounded-2xl border border-white/10 bg-white/[.04] p-6">
        <PackageCheck className="text-cyan-300"/>
        <h2 className="mt-4 text-xl font-semibold">{service.name}</h2>
        <p className="mt-2 text-sm leading-6 text-slate-400">{service.summary}</p>
        <div className="mt-5"><p className="text-xs uppercase tracking-wider text-slate-500">Pricing</p><p className="mt-1 text-xl font-bold">{priceLabel}</p><p className="mt-1 text-xs text-slate-500">{packages.length ? `${packages.length} available package ${packages.length === 1 ? "option" : "options"}` : "Scope and price confirmed after consultation"}</p></div>
        <Link href={`/service-packages/${service.slug}`} className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-cyan-300">View full service details <ArrowUpRight size={15}/></Link>
      </article>;
    })}</div>
  </div></main>;
}
