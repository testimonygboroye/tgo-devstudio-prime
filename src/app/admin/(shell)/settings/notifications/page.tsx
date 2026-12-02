import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth/serverSession";
import { getAdminBasePath } from "@/lib/adminPath";
import PushNotificationSetup from "@/components/admin/PushNotificationSetup";

export default async function AdminNotificationSettingsPage() {
  const basePath = getAdminBasePath();
  const session = await getServerSession();

  if (!session) {
    redirect(`${basePath}/login`);
  }

  if (!session.role.isFounderRole) {
    redirect(`${basePath}/settings`);
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="font-mono text-xs uppercase tracking-widest text-neutral-400">
          Founder
        </p>
        <h1 className="mt-1 text-3xl font-bold brand-gradient-text">
          Notification Settings
        </h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          Manage TGO push delivery on this device. The notification sound is controlled by your Android notification channel, not by an in-page sound player.
        </p>
      </header>

      <div className="surface-card rounded-2xl border border-[var(--border-subtle)] p-5 sm:p-6">
        <PushNotificationSetup />
        <div className="mx-4 mb-3 rounded-xl border border-white/10 bg-white/[.025] p-4 text-xs leading-6 text-[var(--text-secondary)]">
          <p className="font-semibold text-[var(--text-primary)]">Choose the sound on Android</p>
          <p className="mt-1">After enabling notifications, open Android Settings → Apps → TGO DevStudio Admin (if installed) → Notifications → the TGO notification category → Sound. If you use Chrome without installing the app, open Android Settings → Apps → Chrome → Notifications → Sites → tgo-devstudio-prime.vercel.app, then choose a sound if your Android/Chrome version exposes that site channel.</p>
          <p className="mt-1">Websites cannot open Android’s native sound picker or set a custom notification-channel sound themselves. Android controls the sound independently from other apps and sites where its notification channels are available.</p>
        </div>
      </div>
    </div>
  );
}
