import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allow opening the dev server from another device / LAN IP (not just localhost).
  allowedDevOrigins: ["192.168.2.121"],
  // The app is a fully dynamic, per-tenant dashboard, so we use the classic
  // dynamic rendering model instead of Cache Components.
  serverExternalPackages: ["@electric-sql/pglite", "postgres", "playwright", "playwright-core"],
  // Product screenshots are uploaded through a server action (max 5 MB per image).
  experimental: { serverActions: { bodySizeLimit: "12mb" }, agentUpgrade: "security" },
  // The MCP endpoint lives at /api/mcp; /mcp is the short address agents and directories look for.
  async rewrites() {
    return [{ source: "/mcp", destination: "/api/mcp" }];
  },
  // The AI visibility checker was renamed to the AI visibility report. Old links keep working.
  async redirects() {
    return [{ source: "/tools/ai-visibility-check", destination: "/tools/ai-visibility-report", permanent: true }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
