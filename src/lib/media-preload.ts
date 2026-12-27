export type MediaPreloadItem = { url: string; kind: "image" | "video" };
export type MediaPreloadOptions = { imageUrl?: string; videoUrl?: string; timeoutMs?: number };

const mediaPreloadCache = new Map<string, Promise<boolean>>();

export function mediaPreloadCacheKey(item: MediaPreloadItem, sourceUrl = item.url): string {
  return item.kind + ":" + sourceUrl;
}

export function silentVideoUrl(url: string): string {
  return url.includes("/ac_none/") ? url : url.replace("/video/upload/", "/video/upload/ac_none/");
}

export function preloadMedia(item: MediaPreloadItem, options: MediaPreloadOptions = {}): Promise<boolean> {
  const sourceUrl = item.kind === "image" ? options.imageUrl || item.url : options.videoUrl || silentVideoUrl(item.url);
  const key = mediaPreloadCacheKey(item, sourceUrl);
  const cached = mediaPreloadCache.get(key);
  if (cached) return cached;

  const promise = new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      resolve(ok);
    };
    const timeout = window.setTimeout(() => finish(false), Math.max(1000, options.timeoutMs || 20000));

    if (item.kind === "image") {
      const image = new Image();
      image.decoding = "async";
      image.onload = () => {
        void image.decode?.().catch(() => {});
        finish(true);
      };
      image.onerror = () => finish(false);
      image.src = sourceUrl;
      if (image.complete && image.naturalWidth > 0) finish(true);
      return;
    }

    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.onloadeddata = () => finish(true);
    video.onerror = () => finish(false);
    video.src = sourceUrl;
    video.load();
    if (video.readyState >= 2) finish(true);
  });

  mediaPreloadCache.set(key, promise);
  void promise.then((ok) => {
    if (!ok) mediaPreloadCache.delete(key);
  });
  return promise;
}

export async function findNextPlayableMedia<T extends MediaPreloadItem>(
  items: readonly T[],
  currentIndex: number,
  canLoad: (item: T) => Promise<boolean>,
  skipCurrent = false,
): Promise<{ item: T; index: number } | null> {
  if (items.length === 0) return null;
  const attempts = skipCurrent ? items.length - 1 : items.length;
  for (let offset = 1; offset <= attempts; offset += 1) {
    const index = (currentIndex + offset) % items.length;
    const item = items[index];
    if (!item) continue;
    try {
      if (await canLoad(item)) return { item, index };
    } catch {
      // A broken item must not block the remaining media sequence.
    }
  }
  return null;
}
