import AdminRecordList from "@/components/admin/AdminRecordList";
import { getAdminBasePath } from "@/lib/adminPath";
import { connectToDatabase } from "@/lib/db";
import { escapeAdminSearch } from "@/lib/adminSearch";
import FaqItem from "@/models/FaqItem";
import { getServerSession } from "@/lib/auth/serverSession";
import { guardCanView } from "@/lib/auth/pageGuards";

const PAGE_SIZE = 20;

interface PageProps {
  searchParams: Promise<{ q?: string; page?: string }>;
}

export default async function FaqItemsListPage({ searchParams }: PageProps) {
  const session = await getServerSession();
  guardCanView(session!, "faqItems");

  const { q = "", page: pageParam } = await searchParams;
  const query = q.trim();
  const safeQuery = escapeAdminSearch(query);
  const filter = safeQuery ? { $or: [{ question: { $regex: safeQuery, $options: "i" } }, { category: { $regex: safeQuery, $options: "i" } }] } : {};
  const requestedPage = Math.max(1, Number.parseInt(pageParam || "1", 10) || 1);

  await connectToDatabase();
  const [totalCount, initialRecords] = await Promise.all([
    FaqItem.countDocuments(filter),
    FaqItem.find(filter)
      .sort({ category: 1, displayOrder: 1 })
      .skip((requestedPage - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);
  const items = currentPage === requestedPage
    ? initialRecords
    : await FaqItem.find(filter)
        .sort({ category: 1, displayOrder: 1 })
        .skip((currentPage - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
        .lean();

  const basePath = getAdminBasePath();

  function buildHref(page: number) {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    params.set("page", String(page));
    return `${basePath}/faq-items?${params.toString()}`;
  }

  return (
    <AdminRecordList
      eyebrow="KNOWLEDGE & CONVERSION"
      title="FAQ Items"
      description="Maintain clear, accurate answers that help visitors understand your services and process."
      createHref={`${basePath}/faq-items/new`}
      createLabel="New FAQ"
      searchPlaceholder="Search questions…"
      searchValue={query}
      basePath={`${basePath}/faq-items`}
      currentPage={currentPage}
      totalPages={totalPages}
      totalCount={totalCount}
      pageSize={PAGE_SIZE}
      records={items.map((item) => ({ id: item._id.toString(), title: item.question, description: item.answer, status: item.publishStatus, detail: item.category, href: `${basePath}/faq-items/${item._id.toString()}` }))}
      emptyTitle="No frequently asked questions yet"
      emptyDescription="Create the first answer to start your public knowledge base."
      buildHref={buildHref}
    />
  );
}
