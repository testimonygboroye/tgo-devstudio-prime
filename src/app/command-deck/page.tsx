import AdminShellLayout from "@/app/admin/(shell)/layout";
import AdminDashboardPage from "@/app/admin/(shell)/dashboard/page";

/**
 * Explicit page component: Next's route scanner must see a concrete default
 * page export here rather than a re-export of another App Router page module.
 */
export default function CommandDeckPage() {
  return (
    <AdminShellLayout>
      <AdminDashboardPage />
    </AdminShellLayout>
  );
}
