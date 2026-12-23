import type { NextConfig } from "next";

const ContentSecurityPolicy = `
  default-src 'self';
  script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com https://accounts.google.com https://oauth2.googleapis.com https://www.googleapis.com;
  style-src 'self' 'unsafe-inline' https://api.fontshare.com;
  img-src 'self' blob: data: https://res.cloudinary.com https://*.googleusercontent.com;
  font-src 'self' https://api.fontshare.com https://cdn.fontshare.com;
  connect-src 'self' https://api.cloudinary.com https://challenges.cloudflare.com https://accounts.google.com https://oauth2.googleapis.com https://www.googleapis.com;
  media-src 'self' blob: https://res.cloudinary.com;
  frame-src https://challenges.cloudflare.com https://calendly.com https://accounts.google.com;
  frame-ancestors 'none';
  base-uri 'self';
  form-action 'self';
`;

const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: ContentSecurityPolicy.replace(/\n/g, " ").trim(),
  },
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

const nextConfig: NextConfig = {
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 60 * 60 * 24 * 30,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
    ],
  },
  async rewrites() {
    return {
      beforeFiles: [],
      // Keep explicit /command-deck and /command-deck/login routes intact.
      // Resolve every other nested admin URL to the existing admin App Router tree.
      afterFiles: [
        { source: "/command-deck/:path+", destination: "/admin/:path+" },
      ],
      fallback: [],
    };
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
