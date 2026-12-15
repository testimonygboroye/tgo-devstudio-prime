import { connectToDatabase } from "@/lib/db";
import AdminRecordList from "@/components/admin/AdminRecordList";
import Project from "@/models/Project";
import { getServerSession } from "@/lib/auth/serverSession";
import { guardCanView } from "@/lib/auth/pageGuards";
import { getAdminBasePath } from "@/lib/adminPath";
import { escapeAdminSearch } from "@/lib/adminSearch";

const PAGE_SIZE = 10;

interface PageProps {
  searchParams: Promise<{ q?: string; page?: string }>;
}

export default async function CaseStudiesListPage({ searchParams }: PageProps) {
  const session = await getServerSession();
  guardCanView(session!, "caseStudies");
  await connectToDatabase();

  const { q = "", page: pageParam } = await searchParams;
  const requestedPage = Math.max(1, Number.parseInt(pageParam || "1", 10) || 1);
  const basePath = getAdminBasePath();

  const safeQuery = escapeAdminSearch(q.trim());
  const filter = safeQuery ? { title: { $regex: safeQuery, $options: "i" } } : {};

  const [totalCount, initialRecords] = await Promise.all([
    Project.countDocuments(filter),
    Project.find(filter)
      .sort({ createdAt: -1 })
      .skip((requestedPage - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
  ]);
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);
  const projects = currentPage === requestedPage
    ? initialRecords
    : await Project.find(filter)
        .sort({ createdAt: -1 })
        .skip((currentPage - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
        .lean();

  function buildHref(page: number) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    params.set("page", String(page));
    return `${basePath}/case-studies?${params.toString()}`;
  }

  return (
    <AdminRecordList
      eyebrow="PORTFOLIO & PROOF"
      title="Case Studies"
      description="Present project outcomes, delivery stories and measurable client impact."
      createHref={`${basePath}/case-studies/new`}
      createLabel="New case study"
      searchPlaceholder="Search case studies by title…"
      searchValue={q}
      basePath={`${basePath}/case-studies`}
      currentPage={currentPage}
      totalPages={totalPages}
      totalCount={totalCount}
      records={projects.map((project) => ({
      id: project._id.toString(),
      title: project.title,
      description: project.summary,
      status: project.publishStatus,
      detail: [project.status, ...(project.tags || [])].filter(Boolean).join(" · "),
      href: `${basePath}/case-studies/${project._id.toString()}`,
    }))}
      emptyTitle="Your case-study library is empty"
      emptyDescription="Document a completed project to create your first case study."
      buildHref={buildHref}
    />
  );
}
