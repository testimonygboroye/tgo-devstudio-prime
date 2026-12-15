import AdminRecordList from "@/components/admin/AdminRecordList";
import { getAdminBasePath } from "@/lib/adminPath";
import { connectToDatabase } from "@/lib/db";
import { escapeAdminSearch } from "@/lib/adminSearch";
import ProcessStep from "@/models/ProcessStep";
import { getServerSession } from "@/lib/auth/serverSession";
import { guardCanView } from "@/lib/auth/pageGuards";

const PAGE_SIZE = 20;

interface PageProps {
  searchParams: Promise<{ q?: string; page?: string }>;
}

export default async function ProcessListPage({ searchParams }: PageProps) {
  const session = await getServerSession();
  guardCanView(session!, "processSteps");

  const { q = "", page: pageParam } = await searchParams;
  const query = q.trim();
  const safeQuery = escapeAdminSearch(query);
  const filter = safeQuery ? { $or: [{ title: { $regex: safeQuery, $options: "i" } }, { description: { $regex: safeQuery, $options: "i" } }] } : {};
  const requestedPage = Math.max(1, Number.parseInt(pageParam || "1", 10) || 1);

  await connectToDatabase();
  const [totalCount, initialRecords] = await Promise.all([
    ProcessStep.countDocuments(filter),
    ProcessStep.find(filter)
      .sort({ displayOrder: 1 })
      .skip((requestedPage - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);
  const steps = currentPage === requestedPage
    ? initialRecords
    : await ProcessStep.find(filter)
        .sort({ displayOrder: 1 })
        .skip((currentPage - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
        .lean();

  const basePath = getAdminBasePath();

  function buildHref(page: number) {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    params.set("page", String(page));
    return `${basePath}/process?${params.toString()}`;
  }

  return (
    <AdminRecordList
      eyebrow="DELIVERY FRAMEWORK"
      title="Process Steps"
      description="Define the stages and standards that shape the TGO DevStudio delivery experience."
      createHref={`${basePath}/process/new`}
      createLabel="New step"
      searchPlaceholder="Search process stages…"
      searchValue={query}
      basePath={`${basePath}/process`}
      currentPage={currentPage}
      totalPages={totalPages}
      totalCount={totalCount}
      pageSize={PAGE_SIZE}
      records={steps.map((step) => ({ id: step._id.toString(), title: `${String(step.displayOrder + 1).padStart(2, "0")} · ${step.title}`, description: step.description, status: step.publishStatus, detail: `Display order ${step.displayOrder}`, href: `${basePath}/process/${step._id.toString()}` }))}
      emptyTitle="No delivery stages configured"
      emptyDescription="Create the first stage in your delivery framework."
      buildHref={buildHref}
    />
  );
}
