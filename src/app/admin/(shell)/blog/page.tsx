import { connectToDatabase } from "@/lib/db";
import AdminRecordList from "@/components/admin/AdminRecordList";
import BlogPost from "@/models/BlogPost";
import { getServerSession } from "@/lib/auth/serverSession";
import { guardCanView } from "@/lib/auth/pageGuards";
import { getAdminBasePath } from "@/lib/adminPath";
import { escapeAdminSearch } from "@/lib/adminSearch";

const PAGE_SIZE = 10;

interface PageProps {
  searchParams: Promise<{ q?: string; page?: string }>;
}

export default async function BlogListPage({ searchParams }: PageProps) {
  const session = await getServerSession();
  guardCanView(session!, "blogPosts");
  await connectToDatabase();

  const { q = "", page: pageParam } = await searchParams;
  const requestedPage = Math.max(1, Number.parseInt(pageParam || "1", 10) || 1);
  const basePath = getAdminBasePath();

  const safeQuery = escapeAdminSearch(q.trim());
  const filter = safeQuery ? { title: { $regex: safeQuery, $options: "i" } } : {};

  const [totalCount, initialRecords] = await Promise.all([
    BlogPost.countDocuments(filter),
    BlogPost.find(filter)
      .sort({ createdAt: -1 })
      .skip((requestedPage - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
  ]);
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);
  const posts = currentPage === requestedPage
    ? initialRecords
    : await BlogPost.find(filter)
        .sort({ createdAt: -1 })
        .skip((currentPage - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
        .lean();

  function buildHref(page: number) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    params.set("page", String(page));
    return `${basePath}/blog?${params.toString()}`;
  }

  return (
    <AdminRecordList
      eyebrow="CONTENT LIBRARY"
      title="Blog"
      description="Manage editorial publishing, scheduled releases and the articles representing TGO DevStudio."
      createHref={`${basePath}/blog/new`}
      createLabel="New article"
      searchPlaceholder="Search articles by title…"
      searchValue={q}
      basePath={`${basePath}/blog`}
      currentPage={currentPage}
      totalPages={totalPages}
      totalCount={totalCount}
      records={posts.map((post) => ({
      id: post._id.toString(),
      title: post.title,
      description: post.excerpt,
      status: post.publishStatus,
      detail: [post.scheduledFor && post.publishStatus === "scheduled" ? `Scheduled for ${new Date(post.scheduledFor).toLocaleString()}` : "", post.tags?.length ? post.tags.join(" · ") : "No tags assigned"].filter(Boolean).join(" · "),
      href: `${basePath}/blog/${post._id.toString()}`,
    }))}
      emptyTitle="Your editorial library is ready"
      emptyDescription="Create the first article to begin building the publication library."
      buildHref={buildHref}
    />
  );
}
