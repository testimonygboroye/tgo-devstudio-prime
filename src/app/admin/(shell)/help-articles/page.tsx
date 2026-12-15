import AdminRecordList from "@/components/admin/AdminRecordList";
import { getAdminBasePath } from "@/lib/adminPath";
import { connectToDatabase } from "@/lib/db";
import { escapeAdminSearch } from "@/lib/adminSearch";
import HelpArticle from "@/models/HelpArticle";
import { getServerSession } from "@/lib/auth/serverSession";
import { guardCanView } from "@/lib/auth/pageGuards";

const PAGE_SIZE = 20;

interface PageProps {
  searchParams: Promise<{ q?: string; page?: string }>;
}

export default async function HelpArticlesListPage({ searchParams }: PageProps) {
  const session = await getServerSession();
  guardCanView(session!, "helpArticles");

  const { q = "", page: pageParam } = await searchParams;
  const query = q.trim();
  const safeQuery = escapeAdminSearch(query);
  const filter = safeQuery ? { $or: [{ title: { $regex: safeQuery, $options: "i" } }, { category: { $regex: safeQuery, $options: "i" } }] } : {};
  const requestedPage = Math.max(1, Number.parseInt(pageParam || "1", 10) || 1);

  await connectToDatabase();
  const [totalCount, initialRecords] = await Promise.all([
    HelpArticle.countDocuments(filter),
    HelpArticle.find(filter)
      .sort({ category: 1, title: 1 })
      .skip((requestedPage - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);
  const articles = currentPage === requestedPage
    ? initialRecords
    : await HelpArticle.find(filter)
        .sort({ category: 1, title: 1 })
        .skip((currentPage - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
        .lean();

  const basePath = getAdminBasePath();

  function buildHref(page: number) {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    params.set("page", String(page));
    return `${basePath}/help-articles?${params.toString()}`;
  }

  return (
    <AdminRecordList
      eyebrow="SUPPORT KNOWLEDGE"
      title="Help Articles"
      description="Manage the internal and public guidance that helps people complete tasks confidently."
      createHref={`${basePath}/help-articles/new`}
      createLabel="New article"
      searchPlaceholder="Search help articles…"
      searchValue={query}
      basePath={`${basePath}/help-articles`}
      currentPage={currentPage}
      totalPages={totalPages}
      totalCount={totalCount}
      pageSize={PAGE_SIZE}
      records={articles.map((article) => ({ id: article._id.toString(), title: article.title, description: article.category, status: article.visibility, detail: article.requiredContentType || "Available to configured audience", href: `${basePath}/help-articles/${article._id.toString()}` }))}
      emptyTitle="No help articles created"
      emptyDescription="Publish the first guidance article for your support library."
      buildHref={buildHref}
    />
  );
}
