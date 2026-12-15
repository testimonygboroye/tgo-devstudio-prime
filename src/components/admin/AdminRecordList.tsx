import Link from "next/link";
import { ArrowUpRight, FilePlus2, SearchX } from "lucide-react";
import AdminPagination from "@/components/admin/AdminPagination";
import AdminSearchBar from "@/components/admin/AdminSearchBar";

export interface AdminRecordListItem {
  id: string;
  title: string;
  description?: string;
  status?: string;
  detail?: string;
  href: string;
  updatedAt?: string;
}

interface AdminRecordListProps {
  eyebrow: string;
  title: string;
  description: string;
  createHref: string;
  createLabel: string;
  searchPlaceholder: string;
  searchValue: string;
  basePath: string;
  currentPage: number;
  totalPages: number;
  totalCount: number;
  pageSize?: number;
  records: AdminRecordListItem[];
  emptyTitle: string;
  emptyDescription: string;
  buildHref: (page: number) => string;
}

function statusTone(status = "") {
  const value = status.toLowerCase();
  if (["published", "active", "approved", "complete", "completed", "resolved"].includes(value)) return "is-positive";
  if (["scheduled", "pending", "in-progress", "in progress", "review"].includes(value)) return "is-progress";
  if (["rejected", "failed", "archived", "suspended"].includes(value)) return "is-negative";
  return "is-neutral";
}

export default function AdminRecordList(props: AdminRecordListProps) {
  const {
    eyebrow,title,description,createHref,createLabel,searchPlaceholder,searchValue,
    basePath,currentPage,totalPages,totalCount,pageSize = 10,records,emptyTitle,emptyDescription,buildHref,
  } = props;

  return (
    <section className="tgo-record-workspace space-y-6" aria-labelledby="admin-record-title">
      <header className="tgo-record-header">
        <div className="min-w-0">
          <p className="tgo-record-eyebrow">{eyebrow}</p>
          <h1 id="admin-record-title">{title}</h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--text-secondary)]">{description}</p>
        </div>
        <Link href={createHref} className="tgo-record-create">
          <FilePlus2 size={16} aria-hidden="true" />
          <span>{createLabel}</span>
        </Link>
      </header>

      <div className="tgo-record-toolbar">
        <div className="min-w-0 flex-1">
          <AdminSearchBar placeholder={searchPlaceholder} defaultValue={searchValue} basePath={basePath} />
        </div>
        <div className="tgo-record-count" aria-live="polite">
          <span className="tgo-record-count-value">{totalCount.toLocaleString()}</span>
          <span>{searchValue ? "matching records" : "total records"}</span>
        </div>
      </div>

      {searchValue && (
        <p className="text-xs text-[var(--text-muted)]">
          Search results for <strong className="font-semibold text-[var(--text-primary)]">“{searchValue}”</strong>
        </p>
      )}

      {records.length === 0 ? (
        <div className="tgo-record-empty">
          <span className="tgo-record-empty-icon"><SearchX size={22} aria-hidden="true" /></span>
          <h2>{searchValue ? "No matching records" : emptyTitle}</h2>
          <p>{searchValue ? "Try a different search term, or clear the search to see all records." : emptyDescription}</p>
          {!searchValue && <Link href={createHref}>{createLabel}</Link>}
        </div>
      ) : (
        <div className="tgo-record-list" aria-label={title + " records"}>
          {records.map((record,index) => (
            <Link key={record.id} href={record.href} className="tgo-record-row">
              <span className="tgo-record-index">{String((currentPage - 1) * pageSize + index + 1).padStart(2,"0")}</span>
              <span className="tgo-record-copy">
                <span className="tgo-record-name">{record.title}</span>
                {record.description && <span className="tgo-record-description">{record.description}</span>}
                {record.detail && <span className="tgo-record-detail">{record.detail}</span>}
              </span>
              <span className={"tgo-record-status " + statusTone(record.status)}>{record.status || "Draft"}</span>
              <span className="tgo-record-open" aria-hidden="true"><ArrowUpRight size={17} /></span>
            </Link>
          ))}
        </div>
      )}

      {records.length > 0 && (
        <div className="tgo-record-footer">
          <p>Showing <strong>{(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize,totalCount)}</strong> of <strong>{totalCount}</strong></p>
          <AdminPagination currentPage={currentPage} totalPages={totalPages} buildHref={buildHref} />
        </div>
      )}
    </section>
  );
}
