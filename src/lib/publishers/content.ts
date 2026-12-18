// Turns a finished article into what a CMS needs. Pure code (no network, no server-only), so it can be tested on its own.
import { markdownToHtml } from "./render";

/** Ids of the app's images (asset:ID) used in an article body, in order, without repeats. */
export function assetIdsIn(markdown: string): string[] {
  const out: string[] = [];
  for (const m of markdown.matchAll(/\]\(asset:([a-zA-Z0-9-]+)\)/g)) if (!out.includes(m[1])) out.push(m[1]);
  return out;
}

const plain = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim().toLowerCase();

/**
 * The article body as HTML for a CMS editor. Images point at `urls` (where the CMS stored them).
 * A leading H1 that repeats the title is removed, because the CMS shows the title in its own field.
 */
export function articleHtml(markdown: string, title: string, urls: Map<string, string>): string {
  const withUrls = markdown.replace(/\]\(asset:([a-zA-Z0-9-]+)\)/g, (m, id: string) => (urls.has(id) ? `](${urls.get(id)})` : m));
  let html = markdownToHtml(withUrls).trim();
  const lead = html.match(/^<h1[^>]*>([\s\S]*?)<\/h1>\s*/i);
  if (lead && plain(lead[1]) === plain(title)) html = html.slice(lead[0].length);
  // Anything still pointing at asset: has no public address. Drop the image instead of publishing a broken one.
  html = html.replace(new RegExp(`<img[^>]*src="asset:[^"]*"[^>]*>`, "gi"), "");
  return html;
}

/** FAQ structured data, from the article's FAQ. Empty when there is none. */
export function faqJsonLd(faq: { question: string; answer: string }[]): string {
  if (faq.length === 0) return "";
  const data = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })) };
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;
}

/** The last path part of a page address, which WordPress uses as the post's slug. Empty for the home page. */
export function slugFromUrl(url: string): string {
  try {
    const parts = new URL(url).pathname.split("/").filter(Boolean);
    return decodeURIComponent(parts[parts.length - 1] ?? "").toLowerCase();
  } catch {
    return "";
  }
}
