export type CloudinaryDestroyOptions = {
  resource_type: string;
  type: "authenticated";
  invalidate: true;
};

export type CloudinaryDestroy = (
  publicId: string,
  options: CloudinaryDestroyOptions,
) => Promise<unknown>;

export async function cleanupOrphanedCloudinaryUpload(
  publicId: string | null,
  resourceType: string,
  destroy: CloudinaryDestroy,
): Promise<boolean> {
  if (!publicId) return true;
  try {
    await destroy(publicId, {
      resource_type: resourceType,
      type: "authenticated",
      invalidate: true,
    });
    return true;
  } catch {
    // Preserve the original database error; callers only log a safe cleanup status.
    return false;
  }
}

export function safeErrorName(error: unknown): string {
  return error instanceof Error && error.name ? error.name.slice(0, 80) : "UnknownError";
}
