import Link from "next/link";
import { ArrowRight, ArrowUpRight, Layers3, Sparkles } from "lucide-react";
import { connectToDatabase } from "@/lib/db";
import CommercialService from "@/models/CommercialService";
import type { Metadata } from "next";
import { getPublicPageContent } from "@/lib/publicSite/getPublicPageContent";
import { serviceCategorySlug } from "@/lib/commercial/catalogue-slugs";

type CataloguePackage = { enabled?: boolean; price?: number; currency?: string; billingModel?: string };
type CatalogueService = { slug: string; name?: string; category?: string; categorySlug?: string; subcategory?: string; currency?: string; packages?: CataloguePackage[]; updatedAt?: Date };
type CatalogueCategory = { slug: string; name: string; services: CatalogueService[]; subcategories: { name: string; services: CatalogueService[] }[] };

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: "Service Packages", description: "Explore TGO DevStudio service packages, detailed scopes, deliverables, timelines and transparent pricing.", alternates: { canonical: "/service-packages" } };
}
const money = (amount: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(amount);

export default async function CommercialServiceCataloguePage() {
  await connectToDatabase();
  const page = await getPublicPageContent("services-catalogue");
  const services = await CommercialService.find({ status: "published" }).sort({ category: 1, subcategory: 1, name: 1 }).lean() as unknown as CatalogueService[];
  const categories = services.reduce<CatalogueCategory[]>((groups, service) => {
    const slug = serviceCategorySlug(service);
    let group = groups.find((item) => item.slug === slug);
    if (!group) {
      group = { slug, name: String(service.category || "Other services"), services: [], subcategories: [] };
      groups.push(group);
    }
    group.services.push(service);
    const subcategoryName = String(service.subcategory || "General services");
    let subcategory = group.subcategories.find((item) => item.name === subcategoryName);
    if (!subcategory) {
      subcategory = { name: subcategoryName, services: [] };
      group.subcategories.push(subcategory);
    }
    subcategory.services.push(service);
    return groups;
  }, []);

  return <main className="min-h-screen bg-[#080d20] pb-20 text-white">
    <section className="border-b border-white/10 bg-gradient-to-br from-[#111a3b] via-[#0b1230] to-[#080d20]">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.2em] text-cyan-300"><Sparkles size={14}/>{page.heroEyebrow || "TGO service packages"}</span>
        <h1 className="mt-5 max-w-4xl text-4xl font-bold tracking-tight sm:text-6xl">{page.heroHeadline || "Service packages built around your goals"} <span className="text-cyan-300">{page.heroAccent}</span></h1>
        <p className="mt-5 max-w-2xl text-base leading-8 text-slate-300">{page.heroDescription || "Compare service types, package scopes, deliverables, timelines and transparent pricing before choosing the right engagement."}</p>
        <div className="mt-8 flex flex-wrap gap-4"><Link href="/contact" className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-cyan-500 px-6 py-3 font-semibold">{page.ctaPrimaryLabel || "Discuss a project"}<ArrowRight size={16}/></Link></div>
      </div>
    </section>
    <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
      <p className="text-xs font-bold uppercase tracking-[.2em] text-cyan-300">Browse by category</p>
      <h2 className="mt-3 text-3xl font-bold">Choose the kind of work you need</h2>
      <p className="mt-3 max-w-3xl text-slate-400">Browse the same service categories and service types shown on our Services page. Open a service to review package options, exact inclusions, deliverables, exclusions, timelines, optional add-ons and pricing. All public prices are displayed in USD.</p>
      {!categories.length ? <div className="mt-10 rounded-2xl border border-white/10 bg-white/[.04] p-8"><Layers3 className="text-cyan-300"/><h3 className="mt-4 text-xl font-semibold">Our catalogue is being prepared</h3><p className="mt-2 text-sm text-slate-400">You can still discuss a tailored project with our team.</p><Link href="/contact" className="mt-5 inline-flex items-center gap-2 text-cyan-300">Discuss a project <ArrowUpRight size={16}/></Link></div> :
      <div className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{categories.map((category) => {
        const packages = category.services.flatMap((service) => (service.packages || []).filter((pkg) => pkg.enabled !== false && Number(pkg.price) > 0 && String(pkg.currency || service.currency || "USD").toUpperCase() === "USD"));
        const oneOff = packages.filter((pkg) => pkg.billingModel !== "monthly").map((pkg) => Number(pkg.price));
        const monthly = packages.filter((pkg) => pkg.billingModel === "monthly").map((pkg) => Number(pkg.price));
        const priceLabel = oneOff.length && monthly.length
          ? `${money(Math.min(...oneOff))}–${money(Math.max(...oneOff))} one-off · ${money(Math.min(...monthly))}–${money(Math.max(...monthly))}/mo`
          : oneOff.length ? `${money(Math.min(...oneOff))}–${money(Math.max(...oneOff))} one-off`
          : monthly.length ? `${money(Math.min(...monthly))}–${money(Math.max(...monthly))}/mo` : "Custom quotation";
        return <Link key={category.slug} href={`/service-packages/category/${category.slug}`} className="group rounded-2xl border border-white/10 bg-gradient-to-br from-white/[.06] to-white/[.02] p-6 transition hover:-translate-y-1 hover:border-cyan-300/40">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-300/10 text-cyan-300"><Layers3/></span>
          <h3 className="mt-5 text-xl font-semibold">{category.name}</h3>
          <p className="mt-2 text-sm text-slate-400">{category.subcategories.length} subcategories · {category.services.length} service types</p><div className="mt-4 space-y-3">{category.subcategories.map((subcategory) => <div key={subcategory.name}><p className="text-xs font-semibold uppercase tracking-wide text-cyan-200">{subcategory.name}</p><ul className="mt-1 space-y-1">{subcategory.services.map((service) => <li key={service.slug} className="text-xs text-slate-300">• {service.name}</li>)}</ul></div>)}</div>
          <p className="mt-5 text-sm font-semibold text-white">{priceLabel}</p>
          <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-cyan-300">Explore services <ArrowUpRight size={16}/></span>
        </Link>;
      })}</div>}
    </section>
  </main>;
}
