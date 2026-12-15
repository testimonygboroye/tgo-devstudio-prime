import AdminRecordList from "@/components/admin/AdminRecordList";
import { getAdminBasePath } from "@/lib/adminPath";
import { connectToDatabase } from "@/lib/db";
import { escapeAdminSearch } from "@/lib/adminSearch";
import StackItem from "@/models/StackItem";
import { getServerSession } from "@/lib/auth/serverSession";
import { guardCanView } from "@/lib/auth/pageGuards";

const PAGE_SIZE = 20;

interface PageProps {
  searchParams: Promise<{ q?: string; page?: string }>;
}

export default async function StackItemsListPage({ searchParams }: PageProps) {
  const session = await getServerSession();
  guardCanView(session!, "stackItems");

  const { q = "", page: pageParam } = await searchParams;
  const query = q.trim();
  const safeQuery = escapeAdminSearch(query);
  const filter = safeQuery ? { $or: [{ title: { $regex: safeQuery, $options: "i" } }, { category: { $regex: safeQuery, $options: "i" } }] } : {};
  const requestedPage = Math.max(1, Number.parseInt(pageParam || "1", 10) || 1);

  await connectToDatabase();
  const [totalCount, initialRecords] = await Promise.all([
    StackItem.countDocuments(filter),
    StackItem.find(filter)
      .sort({ category: 1, displayOrder: 1 })
      .skip((requestedPage - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);
  const items = currentPage === requestedPage
    ? initialRecords
    : await StackItem.find(filter)
        .sort({ category: 1, displayOrder: 1 })
        .skip((currentPage - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
        .lean();

  const basePath = getAdminBasePath();

  function buildHref(page: number) {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    params.set("page", String(page));
    return `${basePath}/stack-items?${params.toString()}`;
  }

  return (
    <AdminRecordList
      eyebrow="ENGINEERING & CAPABILITIES"
      title="Technology Stack"
      description="Curate the technologies and platforms represented across the public engineering profile."
      createHref={`${basePath}/stack-items/new`}
      createLabel="Add technology"
      searchPlaceholder="Search technologies…"
      searchValue={query}
      basePath={`${basePath}/stack-items`}
      currentPage={currentPage}
      totalPages={totalPages}
      totalCount={totalCount}
      pageSize={PAGE_SIZE}
      records={items.map((item) => ({ id: item._id.toString(), title: item.title, description: item.description, status: item.publishStatus, detail: item.category, href: `${basePath}/stack-items/${item._id.toString()}` }))}
      emptyTitle="No technology entries yet"
      emptyDescription="Add the first technology to your engineering stack."
      buildHref={buildHref}
    />
  );
}
