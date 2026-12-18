import "server-only";

export type SitemapEntry = { url: string; lastmod?: string };

const UA = "AgenticSEO-Bot/1.0 (+inventory)";

async function fetchText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(20_000) });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

function locs(xml: string, tag: "sitemap" | "url"): SitemapEntry[] {
  const out: SitemapEntry[] = [];
  const re = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "g");
  let m;
  while ((m = re.exec(xml))) {
    const loc = m[1].match(/<loc>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/loc>/)?.[1]?.trim();
    const lastmod = m[1].match(/<lastmod>\s*([\s\S]*?)\s*<\/lastmod>/)?.[1]?.trim();
    if (loc) out.push({ url: loc.replace(/&amp;/g, "&"), lastmod });
  }
  return out;
}

/** Reads robots.txt sitemaps (or /sitemap.xml) and returns up to `max` page URLs. */
export async function readSitemap(siteUrl: string, max = 2000): Promise<SitemapEntry[]> {
  const origin = new URL(siteUrl).origin;
  const robots = await fetchText(`${origin}/robots.txt`);
  const queue = [
    ...(robots?.match(/^sitemap:\s*(\S+)/gim)?.map((l) => l.replace(/^sitemap:\s*/i, "")) ?? []),
  ];
  if (queue.length === 0) queue.push(`${origin}/sitemap.xml`, `${origin}/sitemap_index.xml`);

  const seen = new Set<string>();
  const pages = new Map<string, SitemapEntry>();
  while (queue.length && pages.size < max && seen.size < 50) {
    const sm = queue.shift()!;
    if (seen.has(sm)) continue;
    seen.add(sm);
    const xml = await fetchText(sm);
    if (!xml) continue;
    for (const child of locs(xml, "sitemap")) queue.push(child.url);
    for (const p of locs(xml, "url")) if (!pages.has(p.url)) pages.set(p.url, p);
  }
  return [...pages.values()].slice(0, max);
}

export function urlPath(url: string): string {
  try {
    const u = new URL(url);
    return u.pathname.replace(/\/+$/, "") || "/";
  } catch {
    return url;
  }
}

export function guessPageType(path: string): string {
  const p = path.toLowerCase();
  if (p === "/") return "home";
  if (/\/(blog|articles|posts|news|guides|resources)\//.test(p + "/") && p.split("/").length > 2) return "blog";
  if (/pricing/.test(p)) return "pricing";
  if (/\b(vs|alternative|alternatives|compare|comparison)\b/.test(p.replace(/[-/]/g, " "))) return "comparison";
  if (/\/(docs|help|support|kb)\b/.test(p)) return "docs";
  if (/\/(features|product|solutions|use-cases|integrations)\b/.test(p)) return "landing";
  if (/\/(tag|category|author|page)\//.test(p)) return "archive";
  return "other";
}

/** Fetches a live page and returns its text content (for refresh tickets). */
export async function fetchPageText(url: string, maxChars = 30000): Promise<{ title: string; metaDescription: string; text: string; contentImages: number } | null> {
  const html = await fetchText(url);
  if (!html) return null;
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? "";
  const metaTag = html.match(/<meta[^>]*name=["']description["'][^>]*>/i)?.[0] ?? "";
  const metaDescription = (metaTag.match(/content=["']([^"']*)["']/i)?.[1] ?? "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').trim();
  const main = html.match(/<(article|main)[^>]*>([\s\S]*?)<\/\1>/i)?.[2] ?? html;
  const text = main
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<nav[\s\S]*?<\/nav>|<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<h([1-6])[^>]*>/gi, (_m, n) => `\n${"#".repeat(Number(n))} `)
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&rsquo;/g, "'")
    .replace(/&quot;|&ldquo;|&rdquo;/g, '"')
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
  // Pictures in the page body. Logos, icons and avatars are decoration, not content.
  const contentImages = (main.replace(/<script[\s\S]*?<\/script>|<nav[\s\S]*?<\/nav>|<footer[\s\S]*?<\/footer>/gi, " ").match(/<img\b[^>]*>/gi) ?? []).filter((t) => !/logo|icon|avatar|favicon|sprite|emoji|badge/i.test(t)).length;
  return { title, metaDescription, text: text.slice(0, maxChars), contentImages };
}
