import AdminRecordList from "@/components/admin/AdminRecordList";
import { getAdminBasePath } from "@/lib/adminPath";
import { connectToDatabase } from "@/lib/db";
import { escapeAdminSearch } from "@/lib/adminSearch";
import StackItem from "@/models/StackItem";
import { getServerSession } from "@/lib/auth/serverSession";
import { guardCanView } from "@/lib/auth/pageGuards";

interface PageProps {
  searchParams: Promise<{ q?: string }>;
}

export default async function StackItemsListPage({ searchParams }: PageProps) {
  const session = await getServerSession();
  guardCanView(session!, "stackItems");

  const { q = "" } = await searchParams;
  const safeQuery = escapeAdminSearch(q.trim());
  const filter = safeQuery ? { $or: [{ title: { $regex: safeQuery, $options: "i" } }, { category: { $regex: safeQuery, $options: "i" } }] } : {};

  await connectToDatabase();
  const items = await StackItem.find(filter).sort({ category: 1, displayOrder: 1 }).lean();
  const basePath = getAdminBasePath();

  return (
    <AdminRecordList
      eyebrow="ENGINEERING & CAPABILITIES"
      title="Technology Stack"
      description="Curate the technologies and platforms represented across the public engineering profile."
      createHref={`${basePath}/stack-items/new`}
      createLabel="Add technology"
      searchPlaceholder="Search technologies…"
      searchValue={q}
      basePath={`${basePath}/stack-items`}
      currentPage={1}
      totalPages={1}
      totalCount={items.length}
      records={items.map((item) => ({ id: item._id.toString(), title: item.title, description: item.description, status: item.publishStatus, detail: item.category, href: `${basePath}/stack-items/${item._id.toString()}` }))}
      emptyTitle="No technology entries yet"
      emptyDescription="Add the first technology to your engineering stack."
      buildHref={() => `${basePath}/stack-items${q ? `?q=${encodeURIComponent(q)}` : ""}`}
    />
  );
}
