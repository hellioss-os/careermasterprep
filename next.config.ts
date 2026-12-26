import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// Next.js inlines its bootstrap scripts, so script-src needs 'unsafe-inline' without a nonce proxy.
// User text is always rendered by React as text, never as HTML.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self'${isDev ? " ws:" : ""}`,
  "worker-src 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const config: NextConfig = {
  poweredByHeader: false,
  // The development server would otherwise print what people submit.
  logging: { serverFunctions: false },
  // Work trees live inside the repository. Without this, Next.js picks the outer lockfile as the root.
  turbopack: { root: import.meta.dirname },
  serverExternalPackages: ["@react-pdf/renderer", "mammoth", "unpdf"],
  // Read from disk when a PDF is made, so the host has to ship them with that route.
  outputFileTracingIncludes: { "/api/cv/[id]/export": ["./src/server/cv/fonts/*"] },
  experimental: { serverActions: { bodySizeLimit: "1mb" } },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self)" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
        ],
      },
    ];
  },
};

export default config;
