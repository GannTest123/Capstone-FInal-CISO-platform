import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

// Content Security Policy. Next.js injects inline bootstrap scripts, so
// script-src needs 'unsafe-inline' unless nonces are wired in (see
// docs/security-architecture.md, "Known gaps"). No third-party origins are allowed.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  // Every page reads the session and live database rows, so rendering is dynamic.
  cacheComponents: false,
  serverExternalPackages: ["pg", "@prisma/adapter-pg", "exceljs", "pptxgenjs", "@huggingface/transformers"],
  poweredByHeader: false,
  experimental: { serverActions: { bodySizeLimit: "16mb" } }, // knowledge base uploads; the app enforces its own limit
  // The optional local embedding model ships native binaries far above Vercel's 250 MB function limit.
  ...(process.env.VERCEL ? { outputFileTracingExcludes: { "/*": ["node_modules/onnxruntime-node/**", "node_modules/onnxruntime-web/**", "node_modules/@huggingface/**", "corpus/**"] } } : {}),
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: csp },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
      ],
    }];
  },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
