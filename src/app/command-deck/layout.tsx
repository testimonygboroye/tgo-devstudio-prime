import type { ReactNode } from "react";

/**
 * Keep this route group's root layout neutral. The dashboard page mounts the
 * authenticated admin shell explicitly, while the login route must remain
 * outside that shell so unauthenticated users do not get redirected in a loop.
 */
export default function CommandDeckLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
