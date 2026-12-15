import { connectToDatabase } from "@/lib/db";
import AdminRecordList from "@/components/admin/AdminRecordList";
import TeamMember from "@/models/TeamMember";
import { getServerSession } from "@/lib/auth/serverSession";
import { guardCanView } from "@/lib/auth/pageGuards";
import { getAdminBasePath } from "@/lib/adminPath";
import { escapeAdminSearch } from "@/lib/adminSearch";

const PAGE_SIZE = 10;

interface PageProps {
  searchParams: Promise<{ q?: string; page?: string }>;
}

export default async function TeamListPage({ searchParams }: PageProps) {
  const session = await getServerSession();
  guardCanView(session!, "team");
  await connectToDatabase();

  const { q = "", page: pageParam } = await searchParams;
  const requestedPage = Math.max(1, Number.parseInt(pageParam || "1", 10) || 1);
  const basePath = getAdminBasePath();

  const safeQuery = escapeAdminSearch(q.trim());
  const filter = safeQuery
    ? { $or: [{ name: { $regex: safeQuery, $options: "i" } }, { jobTitle: { $regex: safeQuery, $options: "i" } }] }
    : {};

  const [totalCount, initialRecords] = await Promise.all([
    TeamMember.countDocuments(filter),
    TeamMember.find(filter)
      .sort({ displayOrder: 1, createdAt: 1 })
      .skip((requestedPage - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
  ]);
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);
  const teamMembers = currentPage === requestedPage
    ? initialRecords
    : await TeamMember.find(filter)
        .sort({ displayOrder: 1, createdAt: 1 })
        .skip((currentPage - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
        .lean();

  function buildHref(page: number) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    params.set("page", String(page));
    return `${basePath}/team?${params.toString()}`;
  }

  return (
    <AdminRecordList
      eyebrow="PEOPLE & CULTURE"
      title="Team"
      description="Maintain the public team directory, biographies and publishing visibility."
      createHref={`${basePath}/team/new`}
      createLabel="Add team member"
      searchPlaceholder="Search by name or role…"
      searchValue={q}
      basePath={`${basePath}/team`}
      currentPage={currentPage}
      totalPages={totalPages}
      totalCount={totalCount}
      records={teamMembers.map((member) => ({
      id: member._id.toString(),
      title: member.name,
      description: member.bio,
      status: member.publishStatus,
      detail: member.jobTitle,
      href: `${basePath}/team/${member._id.toString()}`,
    }))}
      emptyTitle="No team profiles yet"
      emptyDescription="Add the first profile to build the public team directory."
      buildHref={buildHref}
    />
  );
}
