import {
  cleanupOrphanedCloudinaryUpload,
  safeErrorName,
  type CloudinaryDestroyOptions,
} from "./aiMemoryUpload";

describe("AI memory Cloudinary upload cleanup", () => {
  it("does not call Cloudinary when no upload was created", async () => {
    let calls = 0;
    const destroy = async (_publicId: string, _options: CloudinaryDestroyOptions) => {
      calls += 1;
    };

    await expect(cleanupOrphanedCloudinaryUpload(null, "raw", destroy)).resolves.toBe(true);
    expect(calls).toBe(0);
  });

  it("removes an authenticated orphan with the original resource type", async () => {
    const calls: Array<{ publicId: string; options: CloudinaryDestroyOptions }> = [];
    const destroy = async (publicId: string, options: CloudinaryDestroyOptions) => {
      calls.push({ publicId, options });
    };

    await expect(cleanupOrphanedCloudinaryUpload("private/file-1", "raw", destroy)).resolves.toBe(true);
    expect(calls).toEqual([{
      publicId: "private/file-1",
      options: { resource_type: "raw", type: "authenticated", invalidate: true },
    }]);
  });

  it("does not replace the original failure when cleanup itself fails", async () => {
    const destroy = async (_publicId: string, _options: CloudinaryDestroyOptions) => {
      throw new Error("provider response must not be logged");
    };

    await expect(cleanupOrphanedCloudinaryUpload("private/file-2", "video", destroy)).resolves.toBe(false);
  });

  it("logs only a safe error name, not the provider message", () => {
    const error = new Error("secret-bearing provider response");
    expect(safeErrorName(error)).toBe("Error");
    expect(safeErrorName(error)).not.toContain("secret-bearing");
    expect(safeErrorName("unexpected failure")).toBe("UnknownError");
  });
});
