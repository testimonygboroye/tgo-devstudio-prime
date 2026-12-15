import { redirect } from "next/navigation";
import { Building2, Users, ShieldCheck } from "lucide-react";
import { getServerSession } from "@/lib/auth/serverSession";
import { getAdminBasePath } from "@/lib/adminPath";
import { connectToDatabase } from "@/lib/db";
import Department from "@/models/Department";
import Team from "@/models/Team";
import Position from "@/models/Position";
import EmployeeProfile from "@/models/EmployeeProfile";
import WorkforceRequest from "@/models/WorkforceRequest";
import WorkforceManager from "@/components/admin/platform/WorkforceManager";
import WorkforceOperations from "@/components/admin/platform/WorkforceOperations";
import WorkforceStructureDirectory from "@/components/admin/platform/WorkforceStructureDirectory";
import WorkforceAttendanceReport from "@/components/admin/platform/WorkforceAttendanceReport";
import WorkforceHierarchyAssignments from "@/components/admin/platform/WorkforceHierarchyAssignments";
import WorkforceEmployeeAssignments from "@/components/admin/platform/WorkforceEmployeeAssignments";

export const dynamic = "force-dynamic";

const numberFormat = new Intl.NumberFormat("en");

export default async function WorkforceAdministrationPage() {
  const session = await getServerSession();
  const basePath = getAdminBasePath();
  if (!session) redirect(basePath + "/login");
  if (!session.role.isFounderRole) redirect(basePath + "/dashboard");

  await connectToDatabase();
  const [departments, teams, positions, employees, pendingRequests] = await Promise.all([
    Department.countDocuments({ status: "active" }),
    Team.countDocuments({ status: "active" }),
    Position.countDocuments({ status: "active" }),
    EmployeeProfile.countDocuments({ employmentStatus: { $in: ["active", "onboarding"] } }),
    WorkforceRequest.countDocuments({ status: { $in: ["submitted", "under_review"] } }),
  ]);

  const metrics = [
    { label: "Active departments", value: departments, Icon: Building2 },
    { label: "Active teams", value: teams, Icon: Users },
    { label: "Defined positions", value: positions, Icon: ShieldCheck },
    { label: "Active workforce", value: employees, Icon: Users },
    { label: "Requests awaiting review", value: pendingRequests, Icon: ShieldCheck },
  ];

  return (
    <main className="mx-auto max-w-[1440px] space-y-7 pb-12">
      <header className="admin-page-header">
        <p className="admin-eyebrow">People operations · Workforce administration</p>
        <div className="mt-3 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div className="max-w-3xl">
            <h1 className="admin-page-title">Workforce &amp; organisational management</h1>
            <p className="admin-page-description mt-3">
              Govern the organisation structure, employee lifecycle, team assignments, attendance,
              requests and operational workforce records from one coordinated workspace.
            </p>
          </div>
          <span className="inline-flex w-fit items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)]">
            <span className="h-2 w-2 rounded-full bg-emerald-500" /> Live operational records
          </span>
        </div>
      </header>

      <section aria-label="Workforce overview" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {metrics.map(({ label, value, Icon }) => (
          <article key={label} className="admin-metric">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs leading-5 text-[var(--text-secondary)]">{label}</p>
              <Icon size={17} className="shrink-0 text-[var(--text-muted)]" strokeWidth={1.8} />
            </div>
            <p className="mt-3 font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)] tabular-nums">
              {numberFormat.format(value)}
            </p>
          </article>
        ))}
      </section>

      <section aria-label="Workforce structure and administration" className="space-y-7">
        <WorkforceManager />
        <WorkforceHierarchyAssignments />
        <WorkforceEmployeeAssignments />
        <WorkforceStructureDirectory />
        <WorkforceOperations />
        <WorkforceAttendanceReport />
      </section>
    </main>
  );
}
