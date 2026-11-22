import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

const CONNECT_SOURCES = [
  "'self'",
  "https://hcb.hackclub.com", // live donation totals
  "https://nominatim.openstreetmap.org", // water-body names for collection points
  ...(isDev ? ["ws:", "wss:"] : []),
];

const CSP = [
  "default-src 'self'",
  // Spark needs WebAssembly compilation for its sorter.
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  `connect-src ${CONNECT_SOURCES.join(" ")}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  typescript: {
    ignoreBuildErrors: false,
  },
  reactStrictMode: false,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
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
            // Collection forms use geolocation to place a reading.
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self), payment=(), usb=()",
          },
          {
            key: "Content-Security-Policy",
            value: CSP,
          },
          ...(isDev ? [] : [{
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          }]),
        ],
      },
    ];
  },
};

export default nextConfig;
