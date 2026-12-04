import { isLikelySyntheticBrowserTraffic } from "../visitor";

const syntheticUserAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.8154.6 Safari/537.36";

describe("synthetic analytics profile classification", () => {
  it("recognizes the verified high-volume self-referring UTC desktop cohort", () => {
    expect(isLikelySyntheticBrowserTraffic({
      userAgent: syntheticUserAgent,
      deviceType: "Desktop",
      timezone: "UTC",
      referrer: "https://tgo-devstudio-prime.vercel.app/services",
      host: "tgo-devstudio-prime.vercel.app",
      path: "/services",
    })).toBe(true);
  });

  it("recognizes the short-burst Linux Chrome Google-referrer cohort as suspected automation", () => {
    expect(isLikelySyntheticBrowserTraffic({
      userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36",
      deviceType: "Desktop",
      timezone: "America/New_York",
      referrer: "https://www.google.com/",
      host: "tgo-devstudio-prime.vercel.app",
      path: "/",
    })).toBe(true);
  });

  it("does not classify a different browser or device as synthetic", () => {
    expect(isLikelySyntheticBrowserTraffic({
      userAgent: "Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 Chrome/158.0.0.0 Mobile Safari/537.36",
      deviceType: "Mobile",
      timezone: "Africa/Lagos",
      referrer: "https://tgo-devstudio-prime.vercel.app/",
      host: "tgo-devstudio-prime.vercel.app",
      path: "/",
    })).toBe(false);
  });

  it("does not classify the cohort when its referrer path differs from the viewed page", () => {
    expect(isLikelySyntheticBrowserTraffic({
      userAgent: syntheticUserAgent,
      deviceType: "Desktop",
      timezone: "UTC",
      referrer: "https://tgo-devstudio-prime.vercel.app/",
      host: "tgo-devstudio-prime.vercel.app",
      path: "/services",
    })).toBe(false);
  });

  it("does not classify a same-path referrer from a different host", () => {
    expect(isLikelySyntheticBrowserTraffic({
      userAgent: syntheticUserAgent,
      deviceType: "Desktop",
      timezone: "UTC",
      referrer: "https://example.com/services",
      host: "tgo-devstudio-prime.vercel.app",
      path: "/services",
    })).toBe(false);
  });
});
