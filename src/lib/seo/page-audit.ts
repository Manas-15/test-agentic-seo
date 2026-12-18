// On-page SEO audit of one page from its HTML. Pure code (no network, no server-only), so it can be tested on its own.

export type Severity = "high" | "medium" | "low";
export type AuditIssue = { code: string; severity: Severity; message: string; fix: string };

export type PageAudit = {
  title: string;
  metaDescription: string;
  canonical: string;
  noindex: boolean;
  h1: string[];
  wordCount: number;
  images: number;
  imagesNoAlt: number;
  internalLinks: number;
  externalLinks: number;
  schemaTypes: string[];
  hasViewport: boolean;
  lang: string;
  hasOgTitle: boolean;
  hasOgImage: boolean;
  issues: AuditIssue[];
  score: number;
};

/** One general sentence per issue, for lists that group the same problem across many pages. */
export const ISSUE_TITLE: Record<string, string> = {
  http_error: "Pages that give an error or cannot be reached",
  noindex: "Pages that tell Google not to index them",
  title_missing: "Pages with no title",
  title_long: "Titles that are too long (Google cuts them off after about 60 characters)",
  title_short: "Titles that are too short",
  title_duplicate: "Pages that share the same title",
  meta_missing: "Pages with no meta description",
  meta_long: "Meta descriptions that are too long",
  meta_short: "Meta descriptions that are too short",
  meta_duplicate: "Pages that share the same meta description",
  h1_missing: "Pages with no main heading (H1)",
  h1_multiple: "Pages with more than one main heading (H1)",
  canonical_other: "Pages whose canonical tag points to a different page",
  canonical_missing: "Pages with no canonical tag",
  thin_content: "Pages with very little text",
  img_alt: "Pages with images that have no alt text",
  few_links: "Pages that link to fewer than 3 other pages on your site",
  no_schema: "Blog pages with no structured data",
  viewport_missing: "Pages missing the mobile viewport tag",
  lang_missing: "Pages that do not say which language they use",
  og_missing: "Pages with no social share preview",
};

const PENALTY: Record<Severity, number> = { high: 20, medium: 10, low: 4 };

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&#0?39;|&rsquo;|&apos;/g, "'")
    .replace(/&quot;|&ldquo;|&rdquo;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Reads one attribute from an HTML tag string, in any order and with either quote style. */
function attr(tag: string, name: string): string {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return decode(m?.[1] ?? m?.[2] ?? m?.[3] ?? "");
}

function metaContent(html: string, key: "name" | "property", value: string): string {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (attr(tag, key).toLowerCase() === value) return attr(tag, "content");
  }
  return "";
}

function schemaTypes(html: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const walk = (n: unknown) => {
        if (Array.isArray(n)) return n.forEach(walk);
        if (n && typeof n === "object") {
          const o = n as Record<string, unknown>;
          const t = o["@type"];
          if (typeof t === "string") out.add(t);
          else if (Array.isArray(t)) t.forEach((x) => typeof x === "string" && out.add(x));
          if (o["@graph"]) walk(o["@graph"]);
        }
      };
      walk(JSON.parse(m[1]));
    } catch {
      /* invalid JSON-LD: counts as no structured data */
    }
  }
  return [...out];
}

/** Hosts that mean the same site (www or not). */
const bare = (h: string) => h.replace(/^www\./, "").toLowerCase();

export function auditPage(url: string, html: string, opts: { pageType?: string; status?: number } = {}): PageAudit {
  const status = opts.status ?? 200;
  const pageType = opts.pageType ?? "other";
  const origin = (() => {
    try {
      return new URL(url);
    } catch {
      return null;
    }
  })();

  const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
  const metaDescription = metaContent(html, "name", "description");
  const robots = metaContent(html, "name", "robots").toLowerCase();
  const noindex = /\bnoindex\b/.test(robots);
  const canonical = (() => {
    for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) if (attr(tag, "rel").toLowerCase() === "canonical") return attr(tag, "href");
    return "";
  })();

  const body = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>|<!--[\s\S]*?-->/gi, " ");
  const main = body.match(/<(article|main)\b[^>]*>([\s\S]*?)<\/\1>/i)?.[2] ?? body;
  const content = main.replace(/<(nav|footer|header|aside)\b[\s\S]*?<\/\1>/gi, " ");

  const h1 = [...body.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => decode(m[1])).filter(Boolean);
  const text = decode(content);
  const wordCount = text ? text.split(/\s+/).length : 0;

  const imgs = content.match(/<img\b[^>]*>/gi) ?? [];
  const realImgs = imgs.filter((t) => !/logo|icon|avatar|favicon|sprite|emoji|badge/i.test(t));
  const imagesNoAlt = realImgs.filter((t) => !/\salt\s*=\s*(?:"[^"]+"|'[^']+')/i.test(t)).length;

  let internalLinks = 0;
  let externalLinks = 0;
  for (const m of content.matchAll(/<a\b[^>]*>/gi)) {
    const href = attr(m[0], "href");
    if (!href || /^(#|mailto:|tel:|javascript:)/i.test(href)) continue;
    try {
      const u = new URL(href, origin ?? undefined);
      if (!/^https?:$/.test(u.protocol)) continue;
      if (origin && bare(u.hostname) === bare(origin.hostname)) internalLinks++;
      else externalLinks++;
    } catch {
      /* bad href */
    }
  }

  const types = schemaTypes(html);
  const lang = attr(html.match(/<html\b[^>]*>/i)?.[0] ?? "", "lang");
  const hasViewport = Boolean(metaContent(html, "name", "viewport"));
  const hasOgTitle = Boolean(metaContent(html, "property", "og:title"));
  const hasOgImage = Boolean(metaContent(html, "property", "og:image"));

  const issues: AuditIssue[] = [];
  const add = (code: string, severity: Severity, message: string, fix: string) => issues.push({ code, severity, message, fix });

  if (status >= 400) add("http_error", "high", `The page answers with an error (HTTP ${status}).`, "Fix the page or remove it from the sitemap.");
  if (noindex) add("noindex", "high", "The page tells Google not to index it (noindex).", "Remove the noindex tag if this page should appear on Google.");

  if (!title) add("title_missing", "high", "The page has no title.", "Add a title of 30 to 60 characters with the main keyword near the start.");
  else if (title.length > 65) add("title_long", "low", `The title is ${title.length} characters. Google cuts it off after about 60.`, "Shorten the title to 60 characters or less.");
  else if (title.length < 25) add("title_short", "low", `The title is only ${title.length} characters.`, "Use 30 to 60 characters so the title says what the page is about.");

  if (!metaDescription) add("meta_missing", "high", "The page has no meta description.", "Write 120 to 155 characters that tell people why to click.");
  else if (metaDescription.length > 165) add("meta_long", "low", `The meta description is ${metaDescription.length} characters. Google cuts it off after about 155.`, "Shorten it to 155 characters or less.");
  else if (metaDescription.length < 70) add("meta_short", "low", `The meta description is only ${metaDescription.length} characters.`, "Use 120 to 155 characters.");

  if (h1.length === 0) add("h1_missing", "high", "The page has no main heading (H1).", "Add one H1 that says what the page is about.");
  else if (h1.length > 1) add("h1_multiple", "medium", `The page has ${h1.length} main headings (H1). It should have one.`, "Keep one H1 and turn the others into H2.");

  if (canonical && origin) {
    try {
      const c = new URL(canonical, origin);
      if (c.pathname.replace(/\/+$/, "") !== origin.pathname.replace(/\/+$/, "") || bare(c.hostname) !== bare(origin.hostname)) {
        add("canonical_other", "medium", `The canonical tag points to a different page (${c.href}).`, "If this page should rank on its own, point the canonical tag to itself.");
      }
    } catch {
      /* ignore a bad canonical */
    }
  } else if (!canonical) add("canonical_missing", "low", "The page has no canonical tag.", "Add a canonical tag that points to this page's own address.");

  const needsDepth = pageType === "blog" || pageType === "landing" || pageType === "comparison";
  if (needsDepth && wordCount < 300) add("thin_content", "medium", `The page has only about ${wordCount} words.`, "Add useful detail. Pages that answer a search well are usually 800 words or more.");
  if (imagesNoAlt > 0) add("img_alt", "medium", `${imagesNoAlt} image${imagesNoAlt === 1 ? " has" : "s have"} no alt text.`, "Describe each image in a few words in its alt text.");
  if (needsDepth && internalLinks < 3) add("few_links", "low", `The page links to ${internalLinks} other page${internalLinks === 1 ? "" : "s"} on your site.`, "Add 3 or more links to related pages on your site.");
  if (pageType === "blog" && types.length === 0) add("no_schema", "low", "The page has no structured data.", "Add Article structured data (JSON-LD) so Google and AI assistants read the page better.");
  if (!hasViewport) add("viewport_missing", "medium", "The page is missing the mobile viewport tag.", "Add a viewport meta tag so the page works on phones.");
  if (!lang) add("lang_missing", "low", "The page does not say which language it is in.", 'Add lang="en" (or your language) to the html tag.');
  if (!hasOgTitle || !hasOgImage) add("og_missing", "low", "The page has no social share preview (Open Graph title or image).", "Add og:title and og:image tags so links look right when shared.");

  const score = scoreOf(issues);
  return { title, metaDescription, canonical, noindex, h1, wordCount, images: realImgs.length, imagesNoAlt, internalLinks, externalLinks, schemaTypes: types, hasViewport, lang, hasOgTitle, hasOgImage, issues, score };
}

export const scoreOf = (issues: AuditIssue[]) => Math.max(0, 100 - issues.reduce((n, i) => n + PENALTY[i.severity], 0));

/**
 * Sets the "same title or description as another page" issues on a set of pages, and removes old ones that no longer apply.
 * Scores are recalculated. Call it with every audited page of the site.
 */
export function applyDuplicateIssues<T extends { title: string; metaDescription: string; issues: AuditIssue[]; score: number }>(rows: T[]): void {
  for (const r of rows) r.issues = r.issues.filter((i) => i.code !== "title_duplicate" && i.code !== "meta_duplicate");
  const run = (key: "title" | "metaDescription", code: string, label: string) => {
    const groups = new Map<string, T[]>();
    for (const r of rows) {
      const v = r[key].trim().toLowerCase();
      if (v) groups.set(v, [...(groups.get(v) ?? []), r]);
    }
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      for (const r of group) r.issues.push({ code, severity: "medium", message: `${group.length} pages share this ${label}.`, fix: `Give every page its own ${label} so Google can tell them apart.` });
    }
  };
  run("title", "title_duplicate", "title");
  run("metaDescription", "meta_duplicate", "meta description");
  for (const r of rows) r.score = scoreOf(r.issues);
}
