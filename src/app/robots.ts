import type { MetadataRoute } from "next";
import { MARKETING_URL } from "@/lib/company";

// Public pages are open to search engines and AI crawlers (ChatGPT, Perplexity, Claude, Google-Extended).
// The app itself (dashboards, API, review links) is private.
export default function robots(): MetadataRoute.Robots {
  const privatePaths = ["/sites", "/sites/", "/api/", "/login", "/waitlist", "/onboarding", "/review/", "/reset-password", "/forgot-password"];
  // Article images are served from /api/assets/ and embedded in published pages, so crawlers must be able to fetch them.
  // The longer Allow path wins over the shorter /api/ Disallow.
  const allowed = ["/", "/api/assets/"];
  return {
    rules: [
      { userAgent: "*", allow: allowed, disallow: privatePaths },
      { userAgent: ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "ClaudeBot", "Claude-SearchBot", "Google-Extended"], allow: allowed, disallow: privatePaths },
    ],
    sitemap: `${MARKETING_URL}/sitemap.xml`,
  };
}
