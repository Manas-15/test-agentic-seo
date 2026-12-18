import "server-only";
import sharp from "sharp";

/**
 * Reads a site's real icon from the site itself: the <link rel="icon"> / apple-touch-icon in its homepage HTML,
 * then /favicon.ico. Google's public favicon service is only a last resort: it caches icons and can serve another
 * brand's icon for a domain (it showed a green "C" for wakeupsales.com, whose real logo is a red and black "W").
 */

const HOST_RE = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

/** Only plain domain names are accepted, so the icon fetch can't be pointed at an IP address or a path. */
export function isValidSiteHost(host: string): boolean {
  return HOST_RE.test(host);
}

async function fetchImage(url: string): Promise<Buffer | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000), redirect: "follow", headers: { "user-agent": "Mozilla/5.0 (compatible; AgenticSEO icon reader)" } });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") ?? "";
    if (!type.startsWith("image/") && !/\.(png|ico|jpe?g|svg|webp)(\?|$)/i.test(url)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length > 0 && buf.length < 2_000_000 ? buf : null;
  } catch {
    return null;
  }
}

/** Icon links from the homepage HTML, best first: apple-touch-icon, then the largest declared size. */
function iconCandidates(html: string, base: string): string[] {
  const links = html.match(/<link\b[^>]*>/gi) ?? [];
  const scored: { url: string; score: number }[] = [];
  for (const tag of links) {
    const rel = /\brel\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1].toLowerCase() ?? "";
    if (!/\bicon\b/.test(rel)) continue;
    const href = /\bhref\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    if (!href) continue;
    const sizes = /\bsizes\s*=\s*["'](\d+)x(\d+)/i.exec(tag);
    const size = sizes ? Math.max(Number(sizes[1]), Number(sizes[2])) : 0;
    let url: string;
    try {
      url = new URL(href.replace(/&amp;/g, "&"), base).href;
    } catch {
      continue;
    }
    scored.push({ url, score: (rel.includes("apple") ? 1000 : 0) + size });
  }
  return scored.sort((a, b) => b.score - a.score).map((s) => s.url);
}

/** The site's own icon as a PNG (converted when needed), or null if the site has none we can read. */
export async function readOwnSiteIcon(host: string): Promise<Buffer | null> {
  const origin = `https://${host}/`;
  let html = "";
  try {
    const res = await fetch(origin, { signal: AbortSignal.timeout(5000), redirect: "follow", headers: { "user-agent": "Mozilla/5.0 (compatible; AgenticSEO icon reader)" } });
    if (res.ok) html = (await res.text()).slice(0, 300_000);
  } catch {
    html = "";
  }
  const urls = [...iconCandidates(html, origin), new URL("/favicon.ico", origin).href];
  for (const url of urls) {
    const raw = await fetchImage(url);
    if (!raw) continue;
    try {
      return await sharp(raw).resize(128, 128, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
    } catch {
      // Not an image sharp can read (e.g. a broken .ico); try the next candidate.
    }
  }
  return null;
}

/** The site's icon as a PNG: its own icon first, then Google's favicon service as a fallback. Null if neither has one. */
export async function getSiteIconPng(host: string): Promise<Buffer | null> {
  if (!isValidSiteHost(host)) return null;
  const own = await readOwnSiteIcon(host);
  if (own) return own;
  try {
    const res = await fetch(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128`, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    return await sharp(Buffer.from(await res.arrayBuffer())).png().toBuffer();
  } catch {
    return null;
  }
}
