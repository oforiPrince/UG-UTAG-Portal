import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    optimizePackageImports: ["lucide-react", "recharts"],
  },
  async redirects() {
    return [
      {
        source: "/dashboard/carousel/:path*",
        destination: "/dashboard/settings/carousel/:path*",
        permanent: false,
      },
      {
        source: "/dashboard/audit",
        destination: "/dashboard/settings/activity-log",
        permanent: false,
      },
      {
        source: "/dashboard/organization",
        destination: "/dashboard/settings/organization",
        permanent: false,
      },
    ];
  },
  async rewrites() {
    const apiOrigin = process.env.INTERNAL_API_URL?.trim().replace(/\/+$/, "") || "http://localhost:8000";
    return {
      // WebSocket upgrades need the server proxy rather than the HTTP API route.
      beforeFiles: [
        {
          source: "/api/v1/realtime",
          has: [{ type: "header", key: "upgrade", value: "websocket" }],
          destination: `${apiOrigin}/api/v1/realtime`,
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async headers() {
    const baseHeaders = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=()",
      },
      { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    ];
    return [
      {
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
      {
        // Allow same-origin iframes for public media so news/event PDFs can
        // open inline without downloading.
        source: "/api/v1/public/media/:path*",
        headers: [
          ...baseHeaders,
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
      {
        // Everything except public media stays unframeable.
        source: "/:path((?!api/v1/public/media/).*)*",
        headers: [
          ...baseHeaders,
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};

export default nextConfig;
