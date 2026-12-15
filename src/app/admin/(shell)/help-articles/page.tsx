import AdminRecordList from "@/components/admin/AdminRecordList";
import { getAdminBasePath } from "@/lib/adminPath";
import { connectToDatabase } from "@/lib/db";
import { escapeAdminSearch } from "@/lib/adminSearch";
import HelpArticle from "@/models/HelpArticle";
import { getServerSession } from "@/lib/auth/serverSession";
import { guardCanView } from "@/lib/auth/pageGuards";

interface PageProps {
  searchParams: Promise<{ q?: string }>;
}

export default async function HelpArticlesListPage({ searchParams }: PageProps) {
  const session = await getServerSession();
  guardCanView(session!, "helpArticles");

  const { q = "" } = await searchParams;
  const safeQuery = escapeAdminSearch(q.trim());
  const filter = safeQuery ? { $or: [{ title: { $regex: safeQuery, $options: "i" } }, { category: { $regex: safeQuery, $options: "i" } }] } : {};

  await connectToDatabase();
  const articles = await HelpArticle.find(filter).sort({ category: 1, title: 1 }).lean();
  const basePath = getAdminBasePath();

  return (
    <AdminRecordList
      eyebrow="SUPPORT KNOWLEDGE"
      title="Help Articles"
      description="Manage the internal and public guidance that helps people complete tasks confidently."
      createHref={`${basePath}/help-articles/new`}
      createLabel="New article"
      searchPlaceholder="Search help articles…"
      searchValue={q}
      basePath={`${basePath}/help-articles`}
      currentPage={1}
      totalPages={1}
      totalCount={articles.length}
      records={articles.map((article) => ({ id: article._id.toString(), title: article.title, description: article.category, status: article.visibility, detail: article.requiredContentType || "Available to configured audience", href: `${basePath}/help-articles/${article._id.toString()}` }))}
      emptyTitle="No help articles created"
      emptyDescription="Publish the first guidance article for your support library."
      buildHref={() => `${basePath}/help-articles${q ? `?q=${encodeURIComponent(q)}` : ""}`}
    />
  );
}
