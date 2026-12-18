import { MARKETING_URL } from "@/lib/company";
import { loadPosts } from "@/lib/blog/store";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function GET() {
  const items = (await loadPosts())
    .map(
      (p) => `<item><title>${esc(p.meta.title)}</title><link>${MARKETING_URL}/blog/${p.slug}</link><guid>${MARKETING_URL}/blog/${p.slug}</guid><pubDate>${new Date(`${p.meta.date}T00:00:00Z`).toUTCString()}</pubDate><description>${esc(p.meta.description)}</description></item>`,
    )
    .join("");
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>The AI Visibility Journal by AgenticSEO</title><link>${MARKETING_URL}/blog</link><description>Research, reviews and playbooks on getting cited in AI search.</description>${items}</channel></rss>`;
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
