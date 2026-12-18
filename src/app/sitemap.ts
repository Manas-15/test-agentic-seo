import type { MetadataRoute } from "next";
import { MARKETING_URL } from "@/lib/company";
import { getAlternatives, getDocs, getJourneyChapters, getLegalPages, PILLARS } from "@/lib/content";
import { loadPosts } from "@/lib/blog/store";

// Rebuild at most hourly, so a post updated outside the admin screens (script, refresh pipeline) still gets a fresh date.
export const revalidate = 3600;

// All public pages. Blog and alternatives use their updated date; legal and docs use their own dates.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const posts = await loadPosts();
  const alts = getAlternatives();
  return [
    { url: `${MARKETING_URL}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${MARKETING_URL}/services`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${MARKETING_URL}/pricing`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${MARKETING_URL}/blog`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${MARKETING_URL}/alternatives`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${MARKETING_URL}/docs`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: `${MARKETING_URL}/journey`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${MARKETING_URL}/roadmap`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    ...getJourneyChapters().map((c) => ({ url: `${MARKETING_URL}/journey/${c.slug}`, lastModified: new Date(`${c.meta.updated || c.meta.published}T00:00:00Z`), changeFrequency: "monthly" as const, priority: 0.6 })),
    ...["", "/ai-crawler-check", "/ai-visibility-report", "/llms-txt", "/schema", "/page-checker", "/buyer-questions", "/test-kit"].map((p) => ({
      url: `${MARKETING_URL}/tools${p}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    ...PILLARS.map((p) => ({ url: `${MARKETING_URL}/blog/category/${p.slug}`, lastModified: now, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...posts.map((p) => ({ url: `${MARKETING_URL}/blog/${p.slug}`, lastModified: new Date(`${p.meta.updated || p.meta.date}T00:00:00Z`), changeFrequency: "monthly" as const, priority: 0.8 })),
    ...alts.map((a) => ({ url: `${MARKETING_URL}/alternatives/${a.slug}`, lastModified: new Date(`${a.meta.updated || a.meta.date}T00:00:00Z`), changeFrequency: "monthly" as const, priority: 0.8 })),
    ...getDocs().map((d) => ({ url: `${MARKETING_URL}${d.href}`, lastModified: now, changeFrequency: "monthly" as const, priority: 0.6 })),
    ...getLegalPages().map((l) => ({ url: `${MARKETING_URL}/legal/${l.slug}`, lastModified: new Date(`${l.meta.updated}T00:00:00Z`), changeFrequency: "yearly" as const, priority: 0.3 })),
  ];
}
