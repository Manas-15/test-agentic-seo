// Website platform detection. No server-only import, so forms can use the labels and the pure detector can be tested.

export const PLATFORMS = ["wordpress", "shopify", "astro", "nextjs", "other"] as const;
export type Platform = (typeof PLATFORMS)[number];

export const PLATFORM_LABEL: Record<Platform, string> = {
  wordpress: "WordPress",
  shopify: "Shopify",
  astro: "Astro",
  nextjs: "Next.js",
  other: "Other / not sure",
};

export function isPlatform(v: unknown): v is Platform {
  return typeof v === "string" && (PLATFORMS as readonly string[]).includes(v);
}

/** What is stored on the site. `source` is "manual" when the user chose it, which detection never overwrites. */
export type PlatformInfo = {
  id: Platform | "";
  source: "detected" | "manual" | "";
  confidence: "high" | "medium" | "";
  /** Short plain-English clues, shown so the user can see why we think so. */
  signals: string[];
};

export const EMPTY_PLATFORM: PlatformInfo = { id: "", source: "", confidence: "", signals: [] };

export type Detection = { id: Platform | ""; confidence: "high" | "medium" | ""; signals: string[] };

type Rule = { platform: Exclude<Platform, "other">; weight: number; signal: string; test: (html: string, h: Record<string, string>) => boolean };

const RULES: Rule[] = [
  // WordPress
  { platform: "wordpress", weight: 3, signal: 'Generator tag says "WordPress"', test: (h) => /<meta[^>]+name=["']generator["'][^>]+content=["'][^"']*wordpress/i.test(h) },
  { platform: "wordpress", weight: 2, signal: "Loads files from /wp-content/ or /wp-includes/", test: (h) => /\/wp-(content|includes)\//i.test(h) },
  { platform: "wordpress", weight: 2, signal: "Links to the WordPress REST API (wp-json)", test: (h, hd) => /rel=["']https:\/\/api\.w\.org\/["']/i.test(h) || /api\.w\.org/i.test(hd.link ?? "") },
  { platform: "wordpress", weight: 1, signal: "Sends an X-Pingback header", test: (_h, hd) => Boolean(hd["x-pingback"]) },
  // Shopify
  { platform: "shopify", weight: 3, signal: "Loads files from cdn.shopify.com", test: (h) => /cdn\.shopify\.com/i.test(h) },
  { platform: "shopify", weight: 3, signal: "Sends a Shopify store header", test: (_h, hd) => Boolean(hd["x-shopid"] || hd["x-shopify-stage"] || hd["x-sorting-hat-shopid"]) },
  { platform: "shopify", weight: 2, signal: "Page code mentions Shopify.theme", test: (h) => /Shopify\.(theme|shop)\b/.test(h) },
  { platform: "shopify", weight: 1, signal: "Mentions myshopify.com", test: (h) => /myshopify\.com/i.test(h) },
  // Astro
  { platform: "astro", weight: 3, signal: 'Generator tag says "Astro"', test: (h) => /<meta[^>]+name=["']generator["'][^>]+content=["']astro/i.test(h) },
  { platform: "astro", weight: 2, signal: "Loads files from /_astro/", test: (h) => /\/_astro\//.test(h) },
  { platform: "astro", weight: 2, signal: "Uses Astro page parts (astro-island)", test: (h) => /<astro-island|data-astro-cid-/i.test(h) },
  // Next.js
  { platform: "nextjs", weight: 3, signal: "Sends X-Powered-By: Next.js", test: (_h, hd) => /next\.js/i.test(hd["x-powered-by"] ?? "") },
  { platform: "nextjs", weight: 2, signal: "Loads files from /_next/", test: (h) => /\/_next\/(static|image)/.test(h) },
  { platform: "nextjs", weight: 2, signal: "Has the __NEXT_DATA__ block", test: (h) => /id=["']__NEXT_DATA__["']|self\.__next_f/.test(h) },
  { platform: "nextjs", weight: 1, signal: "Sends a Next.js cache header", test: (_h, hd) => Boolean(hd["x-nextjs-cache"] || hd["x-nextjs-prerender"] || hd["x-nextjs-matched-path"]) },
];

/** Reads the home page HTML and response headers and returns the most likely platform. Headers must be lower-cased. */
export function detectPlatform(html: string, headers: Record<string, string> = {}): Detection {
  const totals = new Map<Platform, { score: number; signals: string[] }>();
  for (const r of RULES) {
    let hit = false;
    try {
      hit = r.test(html, headers);
    } catch {
      /* a bad rule must never break onboarding */
    }
    if (!hit) continue;
    const cur = totals.get(r.platform) ?? { score: 0, signals: [] };
    cur.score += r.weight;
    cur.signals.push(r.signal);
    totals.set(r.platform, cur);
  }
  const ranked = [...totals.entries()].sort((a, b) => b[1].score - a[1].score);
  const [best, second] = ranked;
  // Need one strong clue, or two weaker ones, and a clear lead over the runner-up (Shopify and Next.js can both show up on a headless store).
  if (!best || best[1].score < 2 || (second && best[1].score - second[1].score < 2)) return { id: "", confidence: "", signals: [] };
  return { id: best[0], confidence: best[1].score >= 4 ? "high" : "medium", signals: best[1].signals };
}

/** Turns a detection into what is stored. A manual choice is kept: detection only fills an empty or detected value. */
export function mergePlatform(current: PlatformInfo | undefined, found: Detection): PlatformInfo {
  if (current?.source === "manual") return current;
  if (!found.id) return current?.source === "detected" ? current : EMPTY_PLATFORM;
  return { id: found.id, source: "detected", confidence: found.confidence, signals: found.signals };
}
