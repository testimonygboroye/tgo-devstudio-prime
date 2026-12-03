import type { MetadataRoute } from "next";
import { connectToDatabase } from "@/lib/db";
import Project from "@/models/Project";
import BlogPost from "@/models/BlogPost";
import JobOpening from "@/models/JobOpening";
import TeamMember from "@/models/TeamMember";
import Review from "@/models/Review";
import HelpArticle from "@/models/HelpArticle";
import CommercialService from "@/models/CommercialService";
import { serviceCategorySlug } from "@/lib/commercial/catalogue-slugs";
import FaqItem from "@/models/FaqItem";
import { getSiteUrl } from "@/lib/siteUrl";
import { slugify } from "@/lib/utils/slugify";
import { getPublicSiteSettings } from "@/lib/publicSite/getPublicSiteSettings";

const STATIC_ROUTES = [
  "",
  "/prelaunch",
  "/services",
  "/service-packages",
  "/industries",
  "/engagement-models",
  "/portfolio",
  "/blog",
  "/careers",
  "/contact",
  "/book-a-call",
  "/about",
  "/process",
  "/team",
  "/testimonials",
  "/faq",
  "/stack",
  "/help",
  "/accessibility",
  "/privacy-policy",
  "/terms-of-service",
  "/usage-policy",
  "/data-deletion",
] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const now = new Date();

  // During prelaunch, publish only the public campaign URL. All other pages
  // are intentionally redirected and should not be advertised to crawlers.
  if (process.env.PRELAUNCH_GATE_ENABLED !== "false") {
    return [{
      url: `${siteUrl}/prelaunch`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1,
    }];
  }

  const publicSettings = await getPublicSiteSettings();
  const teamEnabled = publicSettings?.teamPageEnabled !== false;
  const visibleStaticRoutes = STATIC_ROUTES.filter((route) => teamEnabled || route !== "/team");
  const staticEntries: MetadataRoute.Sitemap = visibleStaticRoutes.map((route) => ({
    url: `${siteUrl}${route}`,
    changeFrequency: (route === "" || route === "/blog" || route === "/portfolio" ? "daily" : "monthly") as MetadataRoute.Sitemap[number]["changeFrequency"],
    priority: route === "" ? 1 : route === "/prelaunch" ? 0.95 : ["/services", "/service-packages", "/portfolio", "/blog", "/contact", "/industries", "/engagement-models"].includes(route) ? 0.85 : 0.55,
  }));

  /*
   * The sitemap itself must never fail just because MongoDB is
   * temporarily unavailable. Google must still be able to read
   * the sitemap and discover the core public pages.
   *
   * Dynamic CMS URLs are included whenever MongoDB is available.
   */
  try {
    await connectToDatabase();

    const [
      projects,
      posts,
      jobs,
      teamMembers,
      reviews,
      helpArticles,
      commercialServices,
      faqItems,
    ] = await Promise.all([
      Project.find({
        publishStatus: "published",
      })
        .select("slug updatedAt")
        .lean(),

      BlogPost.find({
        publishStatus: "published",
      })
        .select("slug updatedAt")
        .lean(),

      JobOpening.find({
        publishStatus: "published",
      })
        .select("slug updatedAt")
        .lean(),

      teamEnabled ? TeamMember.find({ publishStatus: "published" }).select("slug updatedAt").lean() : Promise.resolve([]),

      Review.find({
        status: "approved",
      })
        .select("_id updatedAt")
        .lean(),

      HelpArticle.find({
        visibility: "public",
      })
        .select("_id updatedAt")
        .lean(),

      CommercialService.find({ status: "published" })
        .select("slug category categorySlug updatedAt")
        .lean(),
      FaqItem.find({ publishStatus: "published" }).select("question updatedAt").lean(),
    ]);

    return [
      ...staticEntries,

      ...[...new Map(commercialServices.map((service) => [serviceCategorySlug(service), service])).values()].map((service) => ({
        url: `${siteUrl}/service-packages/category/${serviceCategorySlug(service)}`,
        lastModified: service.updatedAt || now,
        changeFrequency: "weekly" as const,
        priority: 0.8,
      })),
      ...commercialServices.map((service) => ({
        url: `${siteUrl}/service-packages/${service.slug}`,
        lastModified: service.updatedAt || now,
        changeFrequency: "weekly" as const,
        priority: 0.75,
      })),

      ...projects.map((project) => ({
        url: `${siteUrl}/portfolio/${project.slug}`,
        lastModified: project.updatedAt || now,
        changeFrequency: "monthly" as const,
        priority: 0.75,
      })),

      ...posts.map((post) => ({
        url: `${siteUrl}/blog/${post.slug}`,
        lastModified: post.updatedAt || now,
        changeFrequency: "weekly" as const,
        priority: 0.8,
      })),

      ...jobs.map((job) => ({
        url: `${siteUrl}/careers/${job.slug}`,
        lastModified: job.updatedAt || now,
        changeFrequency: "weekly" as const,
        priority: 0.65,
      })),

      ...teamMembers.map((member) => ({
        url: `${siteUrl}/team/${member.slug}`,
        lastModified: member.updatedAt || now,
        changeFrequency: "monthly" as const,
        priority: 0.55,
      })),

      ...reviews.map((review) => ({
        url: `${siteUrl}/testimonials/${review._id}`,
        lastModified: review.updatedAt || now,
        changeFrequency: "monthly" as const,
        priority: 0.45,
      })),

      ...helpArticles.map((article) => ({
        url: `${siteUrl}/help/${article._id}`,
        lastModified: article.updatedAt || now,
        changeFrequency: "monthly" as const,
        priority: 0.5,
      })),
      ...faqItems.map((faq) => ({ url: `${siteUrl}/faq/${slugify(faq.question)}`, lastModified: faq.updatedAt || now, changeFrequency: "monthly" as const, priority: 0.55 })),
    ];
  } catch (error) {
    console.error(
      "[TGO Sitemap] Dynamic sitemap data unavailable:",
      error
    );

    return staticEntries;
  }
}
