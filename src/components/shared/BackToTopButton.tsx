"use client";

/**
 * @deprecated The site-wide GlobalScrollControls component is mounted once
 * in the root layout. Keep the legacy props contract temporarily for existing
 * route layouts, but do not render duplicate page-level controls.
 */
interface BackToTopButtonProps {
  scrollContainerId?: string;
  threshold?: number;
  position?: "left" | "right";
}

export default function BackToTopButton(_props: BackToTopButtonProps) {
  return null;
}
