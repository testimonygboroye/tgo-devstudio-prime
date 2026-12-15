import AdminRecordList from "@/components/admin/AdminRecordList";
import { getAdminBasePath } from "@/lib/adminPath";
import { connectToDatabase } from "@/lib/db";
import HelpArticle from "@/models/HelpArticle";
import { getServerSession } from "@/lib/auth/serverSession";
import { guardCanView } from "@/lib/auth/pageGuards";

export default async function HelpArticlesListPage() {
  const session = await getServerSession();
  guardCanView(session!, "helpArticles");
  await connectToDatabase();
  const articles = await HelpArticle.find().sort({ category: 1, title: 1 }).lean();
  const basePath = getAdminBasePath();

  return (
    <AdminRecordList
      eyebrow="SUPPORT KNOWLEDGE"
      title="Help Articles"
      description="Manage the internal and public guidance that helps people complete tasks confidently."
      createHref={`${basePath}/help-articles/new`}
      createLabel="New article"
      searchPlaceholder="Search help articles…"
      searchValue=""
      basePath={`${basePath}/help-articles`}
      currentPage={1}
      totalPages={1}
      totalCount={articles.length}
      records={articles.map((article) => ({id:article._id.toString(),title:article.title,description:article.category,status:article.visibility,detail:article.requiredContentType || "Available to configured audience",href:`${basePath}/help-articles/${article._id.toString()}`}))}/help-articles/${article._id.toString()}`}))}
      emptyTitle="No help articles created"
      emptyDescription="Publish the first guidance article for your support library."
      buildHref={() => `${basePath}/help-articles`}
    />
  );
}
