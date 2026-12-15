import { connectToDatabase } from "@/lib/db";
import AdminRecordList from "@/components/admin/AdminRecordList";
import JobOpening from "@/models/JobOpening";
import { getServerSession } from "@/lib/auth/serverSession";
import { guardCanView } from "@/lib/auth/pageGuards";
import { getAdminBasePath } from "@/lib/adminPath";
import { escapeAdminSearch } from "@/lib/adminSearch";

const PAGE_SIZE = 10;

interface PageProps {
  searchParams: Promise<{ q?: string; page?: string }>;
}

export default async function CareersListPage({ searchParams }: PageProps) {
  const session = await getServerSession();
  guardCanView(session!, "jobOpenings");
  await connectToDatabase();

  const { q = "", page: pageParam } = await searchParams;
  const requestedPage = Math.max(1, Number.parseInt(pageParam || "1", 10) || 1);
  const basePath = getAdminBasePath();

  const safeQuery = escapeAdminSearch(q.trim());
  const filter = safeQuery ? { title: { $regex: safeQuery, $options: "i" } } : {};

  const [totalCount, initialRecords] = await Promise.all([
    JobOpening.countDocuments(filter),
    JobOpening.find(filter)
      .sort({ createdAt: -1 })
      .skip((requestedPage - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
  ]);
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);
  const jobs = currentPage === requestedPage
    ? initialRecords
    : await JobOpening.find(filter)
        .sort({ createdAt: -1 })
        .skip((currentPage - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
        .lean();

  function buildHref(page: number) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    params.set("page", String(page));
    return `${basePath}/careers?${params.toString()}`;
  }

  return (
    <AdminRecordList
      eyebrow="TALENT & RECRUITMENT"
      title="Careers"
      description="Manage open positions, employment details and the public recruitment pipeline."
      createHref={`${basePath}/careers/new`}
      createLabel="New position"
      searchPlaceholder="Search positions by title…"
      searchValue={q}
      basePath={`${basePath}/careers`}
      currentPage={currentPage}
      totalPages={totalPages}
      totalCount={totalCount}
      records={jobs.map((job) => ({
      id: job._id.toString(),
      title: job.title,
      description: job.summary,
      status: job.publishStatus,
      detail: [job.department, job.locationType, job.employmentType].filter(Boolean).join(" · "),
      href: `${basePath}/careers/${job._id.toString()}`,
    }))}
      emptyTitle="No positions published yet"
      emptyDescription="Create a position when you are ready to invite applications."
      buildHref={buildHref}
    />
  );
}
