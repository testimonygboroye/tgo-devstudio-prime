import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth/serverSession";
import { connectToDatabase } from "@/lib/db";
import EmployeeProfile from "@/models/EmployeeProfile";
import ScrollNavigationSettings from "@/components/settings/ScrollNavigationSettings";
import InstallPortalApp from "@/components/shared/InstallPortalApp";
import ThemeAndLanguageSettings from "@/components/shared/ThemeAndLanguageSettings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Workforce Settings | TGO DevStudio" };

export default async function WorkforceSettingsPage() {
  const session = await getServerSession();
  if (!session || session.user.accountType === "client") {
    redirect("/admin/login?redirect=%2Fworkforce%2Fsettings");
  }

  await connectToDatabase();
  const employee = await EmployeeProfile.findOne({
    userId: session.user._id,
    employmentStatus: { $in: ["active", "onboarding", "on_leave"] },
  }).select("_id").lean();

  if (!employee) redirect("/workforce");

  return (
    <main className="mx-auto max-w-5xl space-y-6 pb-10">
      <header className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-7">
        <p className="text-xs font-semibold uppercase tracking-[.17em] text-[var(--text-muted)]">Workforce portal · Preferences</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--text-primary)]">Workspace settings</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">Configure the navigation experience and installable workforce workspace on this device.</p>
      </header>
      <ThemeAndLanguageSettings mode="theme"/>
      <ScrollNavigationSettings
        portal="workforce" canEdit={true}
        title="Workforce portal scroll speed"
        description="Set the Back to Top and Go to Bottom speeds for this workforce account only."
      />
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Installable workspace</h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">Install the workforce portal as a separate app on this device.</p>
        </div>
        <InstallPortalApp label="Install Workforce Portal" />
      </section>
    </main>
  );
}
