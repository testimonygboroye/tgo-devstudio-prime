import AdminRecordList from "@/components/admin/AdminRecordList";
import { getAdminBasePath } from "@/lib/adminPath";
import { connectToDatabase } from "@/lib/db";
import { escapeAdminSearch } from "@/lib/adminSearch";
import FaqItem from "@/models/FaqItem";
import { getServerSession } from "@/lib/auth/serverSession";
import { guardCanView } from "@/lib/auth/pageGuards";

interface PageProps {
  searchParams: Promise<{ q?: string }>;
}

export default async function FaqItemsListPage({ searchParams }: PageProps) {
  const session = await getServerSession();
  guardCanView(session!, "faqItems");

  const { q = "" } = await searchParams;
  const safeQuery = escapeAdminSearch(q.trim());
  const filter = safeQuery ? { $or: [{ question: { $regex: safeQuery, $options: "i" } }, { category: { $regex: safeQuery, $options: "i" } }] } : {};

  await connectToDatabase();
  const items = await FaqItem.find(filter).sort({ category: 1, displayOrder: 1 }).lean();
  const basePath = getAdminBasePath();

  return (
    <AdminRecordList
      eyebrow="KNOWLEDGE & CONVERSION"
      title="FAQ Items"
      description="Maintain clear, accurate answers that help visitors understand your services and process."
      createHref={`${basePath}/faq-items/new`}
      createLabel="New FAQ"
      searchPlaceholder="Search questions…"
      searchValue={q}
      basePath={`${basePath}/faq-items`}
      currentPage={1}
      totalPages={1}
      totalCount={items.length}
      records={items.map((item) => ({ id: item._id.toString(), title: item.question, description: item.answer, status: item.publishStatus, detail: item.category, href: `${basePath}/faq-items/${item._id.toString()}` }))}
      emptyTitle="No frequently asked questions yet"
      emptyDescription="Create the first answer to start your public knowledge base."
      buildHref={() => `${basePath}/faq-items${q ? `?q=${encodeURIComponent(q)}` : ""}`}
    />
  );
}
