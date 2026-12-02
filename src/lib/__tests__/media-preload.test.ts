import {
  findNextPlayableMedia,
  mediaPreloadCacheKey,
  preloadMedia,
  type MediaPreloadItem,
} from "@/lib/media-preload";

describe("media preload safety", () => {
  const originalImage = globalThis.Image;

  afterEach(() => {
    Object.defineProperty(globalThis, "Image", {
      configurable: true,
      writable: true,
      value: originalImage,
    });
    jest.restoreAllMocks();
  });

  it("treats an image load error as unavailable instead of ready", async () => {
    const image: any = {
      decoding: "",
      onload: null,
      onerror: null,
      src: "",
      decode: jest.fn().mockResolvedValue(undefined),
    };
    Object.defineProperty(globalThis, "Image", {
      configurable: true,
      writable: true,
      value: jest.fn(() => image),
    });

    const pending = preloadMedia({ kind: "image", url: "https://media.example.test/broken.png" });
    image.onerror?.(new Event("error"));

    await expect(pending).resolves.toBe(false);
  });

  it("treats a video load error as unavailable instead of ready", async () => {
    const video: any = {
      muted: false,
      playsInline: false,
      preload: "",
      onloadeddata: null,
      onerror: null,
      src: "",
      load: jest.fn(),
    };
    const createElement = document.createElement.bind(document);
    jest.spyOn(document, "createElement").mockImplementation(((tagName: string, options?: ElementCreationOptions) => {
      if (tagName === "video") return video as HTMLVideoElement;
      return createElement(tagName, options);
    }) as typeof document.createElement);

    const pending = preloadMedia({ kind: "video", url: "https://media.example.test/broken.mp4" });
    expect(video.load).toHaveBeenCalled();
    video.onerror?.(new Event("error"));

    await expect(pending).resolves.toBe(false);
  });

  it("keeps image and video cache entries separate when URLs match", () => {
    const url = "https://media.example.test/shared";
    expect(mediaPreloadCacheKey({ kind: "image", url })).not.toBe(
      mediaPreloadCacheKey({ kind: "video", url })
    );
  });

  it("skips failed items and selects the next playable item", async () => {
    const items: MediaPreloadItem[] = [
      { kind: "image", url: "first" },
      { kind: "video", url: "broken" },
      { kind: "image", url: "playable" },
    ];
    const canLoad = jest.fn(async (item: MediaPreloadItem) => item.url === "playable");

    await expect(findNextPlayableMedia(items, 0, canLoad, true)).resolves.toEqual({
      item: items[2],
      index: 2,
    });
    expect(canLoad).toHaveBeenCalledTimes(2);
  });

  it("returns no next item when every alternative fails", async () => {
    const items: MediaPreloadItem[] = [
      { kind: "image", url: "first" },
      { kind: "video", url: "second" },
    ];

    await expect(findNextPlayableMedia(items, 0, async () => false, true)).resolves.toBeNull();
  });
});
