import "server-only";
import { fetchPageText } from "./sitemap";
import { detectPlatform, type Detection } from "@/lib/platform";

export type SiteScan = {
  url: string;
  title: string;
  metaDescription: string;
  htmlLang: string;
  links: { href: string; text: string }[];
  pages: { url: string; title: string; text: string }[];
  /** The website platform, from the page code and headers. id is empty when nothing matched. */
  platform: Detection;
};

const UA = "AgenticSEO-Bot/1.0 (+profile)";
// Comparison pages list the competitors by name, so they get their own slot and a longer read.
const COMPARE_PAGES = /\/(alternatives|compare|comparisons|vs|competitors)(\/|$)/i;
const KEY_PAGES = /\/(about|about-us|company|pricing|plans|features|product|products|solutions|services|why|customers|use-cases|integrations)(\/|$)/i;

function decode(s: string) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&rsquo;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Reads the home page and up to 4 key pages, and lists the home page links (for CTAs). */
export async function scanSite(siteUrl: string): Promise<SiteScan> {
  const res = await fetch(siteUrl, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(20_000), redirect: "follow" }).catch((e) => {
    throw new Error(`Could not open ${siteUrl}: ${(e as Error).message}`);
  });
  if (!res.ok) throw new Error(`Could not open ${siteUrl} (HTTP ${res.status}).`);
  const html = await res.text();
  const base = new URL(res.url || siteUrl);
  const headers: Record<string, string> = {};
  res.headers.forEach((v, k) => (headers[k.toLowerCase()] = v));
  let platform = detectPlatform(html, headers);
  // Themes can hide the generator tag, but the WordPress REST API answers at /wp-json/.
  if (!platform.id && (await hasWpJson(base.origin))) {
    platform = { id: "wordpress", confidence: "medium", signals: ["The WordPress REST API answers at /wp-json/"] };
  }

  const links: { href: string; text: string }[] = [];
  const seen = new Set<string>();
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    try {
      const u = new URL(m[1], base);
      if (!/^https?:$/.test(u.protocol)) continue;
      const href = u.href.replace(/\/+$/, "");
      const text = decode(m[2]).slice(0, 80);
      if (seen.has(href)) continue;
      seen.add(href);
      links.push({ href, text });
    } catch {
      /* bad href */
    }
    if (links.length >= 150) break;
  }

  const home = await fetchPageText(base.href, 12000);
  const keyUrls = links.filter((l) => new URL(l.href).hostname === base.hostname && KEY_PAGES.test(new URL(l.href).pathname)).slice(0, 4);
  const compareUrls = links.filter((l) => new URL(l.href).hostname === base.hostname && COMPARE_PAGES.test(new URL(l.href).pathname) && !keyUrls.includes(l));
  // Prefer the index (shortest path) over a single comparison page: it names every competitor.
  compareUrls.sort((a, b) => new URL(a.href).pathname.length - new URL(b.href).pathname.length);
  const extra = await Promise.all([
    ...keyUrls.map(async (l) => ({ url: l.href, ...(await fetchPageText(l.href, 6000)) })),
    ...compareUrls.slice(0, 1).map(async (l) => ({ url: l.href, ...(await fetchPageText(l.href, 16000)) })),
  ]);

  return {
    url: base.href,
    title: decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? ""),
    metaDescription: decode(html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)?.[1] ?? ""),
    htmlLang: html.match(/<html[^>]*\slang=["']([^"']+)["']/i)?.[1] ?? "",
    links,
    platform,
    pages: [
      ...(home ? [{ url: base.href, title: home.title, text: home.text }] : []),
      ...extra.filter((p): p is { url: string; title: string; text: string } => typeof p.text === "string" && p.text.length > 0),
    ],
  };
}

async function hasWpJson(origin: string): Promise<boolean> {
  try {
    const res = await fetch(`${origin}/wp-json/`, { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(6_000), redirect: "follow" });
    if (!res.ok) return false;
    const data = (await res.json()) as { namespaces?: unknown };
    return Array.isArray(data?.namespaces);
  } catch {
    return false;
  }
}
