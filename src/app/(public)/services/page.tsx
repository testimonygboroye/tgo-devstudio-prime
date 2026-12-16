import Link from "next/link";
import { ArrowUpRight, Layers3, Code2 } from "lucide-react";
import { connectToDatabase } from "@/lib/db";
import CommercialService from "@/models/CommercialService";
import type { Metadata } from "next";
import { serviceCategorySlug } from "@/lib/commercial/catalogue-slugs";
import { getPublicPageContent } from "@/lib/publicSite/getPublicPageContent";
import PublicPageHeroArtwork from "@/components/public/PublicPageHeroArtwork";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Our Services",
  description: "Explore TGO DevStudio Prime's software, web, mobile, AI, cloud, cybersecurity and digital engineering services.",
  alternates: { canonical: "/services" },
};

type ServiceRecord = { _id: unknown; slug: string; name: string; category?: string; categorySlug?: string; subcategory?: string; summary?: string };
type Category = { slug: string; name: string; services: ServiceRecord[]; subcategories: { name: string; services: ServiceRecord[] }[] };

export default async function ServicesPage() {
  await connectToDatabase();
  const page = await getPublicPageContent("services");
  const records = await CommercialService.find({ status: "published" })
    .select("slug name category categorySlug subcategory summary")
    .sort({ category: 1, name: 1 })
    .lean() as unknown as ServiceRecord[];
  const categories = records.reduce<Category[]>((groups, service) => {
    const slug = serviceCategorySlug(service);
    let category = groups.find((item) => item.slug === slug);
    if (!category) {
      category = { slug, name: String(service.category || "Other services"), services: [], subcategories: [] };
      groups.push(category);
    }
    category.services.push(service);
    const subcategoryName = String(service.subcategory || "General services");
    let subcategory = category.subcategories.find((item) => item.name === subcategoryName);
    if (!subcategory) {
      subcategory = { name: subcategoryName, services: [] };
      category.subcategories.push(subcategory);
    }
    subcategory.services.push(service);
    return groups;
  }, []);

  return (
    <main className="min-h-screen bg-[#080d20] pb-20 text-white">
      <PublicPageHeroArtwork className="border-b border-white/10" image={page.heroBackgroundImage} mobileImage={page.heroBackgroundImageMobile} position={page.heroImagePosition}>
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.2em] text-cyan-300"><Code2 size={14}/> {page.heroEyebrow || "TGO DevStudio · Our services"}</span>
          <h1 className="mt-5 max-w-4xl text-4xl font-bold tracking-tight sm:text-6xl">{page.heroHeadline || "Digital engineering services for ideas that need to work in the real world."} {page.heroAccent}</h1>
          <p className="mt-5 max-w-3xl text-base leading-8 text-slate-300">{page.heroDescription || "We design, build, integrate and support digital products and technology systems—from websites and mobile applications to enterprise platforms, AI solutions, cloud infrastructure and security engineering."}</p>
        </div>
      </PublicPageHeroArtwork>
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-cyan-300">Service directory</p>
        <h2 className="mt-3 text-3xl font-bold">Explore our service categories</h2>
        <p className="mt-3 max-w-3xl text-slate-400">Browse the categories and their specific service types. Each entry describes the kind of engineering work we provide.</p>
        {!categories.length ? (
          <div className="mt-10 rounded-2xl border border-white/10 bg-white/[.04] p-8">
            <Layers3 className="text-cyan-300"/><h3 className="mt-4 text-xl font-semibold">Service directory is being updated</h3>
            <p className="mt-2 text-sm text-slate-400">Contact our team to discuss the engineering support you need.</p>
            <Link href="/contact" className="mt-5 inline-flex items-center gap-2 text-cyan-300">Talk to our team <ArrowUpRight size={16}/></Link>
          </div>
        ) : (
          <div className="mt-9 space-y-10">
            {categories.map((category) => (
              <section key={category.slug} id={category.slug} className="scroll-mt-24 rounded-2xl border border-white/10 bg-white/[.025] p-5 sm:p-7">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div><span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-300/10 text-cyan-300"><Layers3 size={20}/></span>
                    <h3 className="mt-4 text-2xl font-bold">{category.name}</h3>
                    <p className="mt-2 text-sm text-slate-400">{new Set(category.services.map((service) => service.subcategory || "General services")).size} subcategories · {category.services.length} service types.</p>
                  </div>
                  <Link href={`/service-packages/category/${category.slug}`} className="inline-flex items-center gap-2 rounded-full border border-cyan-300/25 px-4 py-2 text-sm font-semibold text-cyan-200 hover:bg-cyan-300/10">Explore this category <ArrowUpRight size={15}/></Link>
                </div>
                <div className="mt-6 space-y-6">
                  {category.subcategories.map((subcategory) => (
                    <div key={subcategory.name}>
                      <h4 className="mb-3 text-sm font-semibold uppercase tracking-wider text-cyan-200">{subcategory.name}</h4>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {subcategory.services.map((service) => (
                          <Link key={String(service._id)} href={`/service-packages/${service.slug}`} className="rounded-xl border border-white/10 bg-[#0b1228]/70 p-4 transition hover:border-cyan-300/35">
                            <h5 className="font-semibold">{service.name}</h5>
                            {service.summary && <p className="mt-2 text-sm leading-6 text-slate-400">{service.summary}</p>}
                            <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300">Explore service <ArrowUpRight size={13}/></span>
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
