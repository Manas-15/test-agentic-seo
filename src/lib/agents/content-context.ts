import { googleCredential } from "@/lib/integrations/google-credential";
import "server-only";
import { and, desc, eq, gte } from "drizzle-orm";
import { schema } from "@/db";
import type { Ticket } from "@/db/schema";
import { fetchPageText, urlPath } from "@/lib/integrations/sitemap";
import { gscQuery, isoDate } from "@/lib/integrations/gsc";
import { splitList, type AgentContext } from "./context";

/** Product screenshots the team uploaded for writers to use. */
export async function libraryImages(ctx: AgentContext) {
  return ctx.db
    .select({ id: schema.assets.id, description: schema.assets.description, alt: schema.assets.alt })
    .from(schema.assets)
    .where(and(eq(schema.assets.siteId, ctx.site.id), eq(schema.assets.library, true)));
}

/** Official pages for product, privacy and data claims (Settings > Business profile > Documentation pages). */
export function docUrls(ctx: AgentContext): string[] {
  return splitList(ctx.config.business.docPages).filter((u) => /^https?:\/\//.test(u));
}

const liveCache = new Map<string, { at: number; text: string }>();

/** Text of the live pricing and documentation pages, so QA can spot outdated facts. Cached for 10 minutes. */
export async function livePages(ctx: AgentContext): Promise<{ url: string; text: string }[]> {
  const origin = new URL(ctx.site.siteUrl).origin;
  const urls = [...new Set([...docUrls(ctx), `${origin}/pricing`])].slice(0, 3);
  const out: { url: string; text: string }[] = [];
  for (const url of urls) {
    const hit = liveCache.get(url);
    if (hit && Date.now() - hit.at < 600_000) {
      if (hit.text) out.push({ url, text: hit.text.slice(0, 4000) });
      continue;
    }
    const page = await fetchPageText(url, 5000).catch(() => null);
    liveCache.set(url, { at: Date.now(), text: page?.text ?? "" });
    if (page?.text) out.push({ url, text: page.text.slice(0, 4000) });
  }
  return out;
}

const STOP = new Set(["a", "an", "the", "for", "to", "of", "in", "on", "and", "or", "with", "how", "what", "is", "your", "my", "best", "vs"]);
const tokens = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => w.replace(/(es|s)$/, ""));

/** Existing pages that already target (most of) the same keyword: a risk of two pages competing. */
export async function overlappingPages(ctx: AgentContext, ticket: Ticket): Promise<{ url: string; title: string; overlap: number }[]> {
  const kw = tokens(ticket.keyword);
  if (kw.length < 2) return [];
  const pages = await ctx.db
    .select({ url: schema.pages.url, path: schema.pages.path, title: schema.pages.title })
    .from(schema.pages)
    .where(eq(schema.pages.siteId, ctx.site.id));
  const own = ticket.targetUrl ? urlPath(ticket.targetUrl) : null;
  const found = pages
    .filter((p) => p.path !== own)
    .map((p) => {
      const have = new Set(tokens(`${p.path} ${p.title}`));
      return { url: p.url, title: p.title, overlap: kw.filter((w) => have.has(w)).length / kw.length };
    })
    .filter((p) => p.overlap >= 0.75)
    .sort((a, b) => b.overlap - a.overlap)
    .slice(0, 5);
  // The page list only ever grows: a post that was deleted or unpublished stays in it. A page that no longer opens (404 or 410)
  // is not a competitor, so it is dropped from the result and removed from the list. A page that cannot be reached for another reason still counts.
  const alive = await Promise.all(
    found.map(async (p) => {
      try {
        const r = await fetch(p.url, { method: "HEAD", redirect: "follow", signal: AbortSignal.timeout(8000) });
        return r.status !== 404 && r.status !== 410;
      } catch {
        return true;
      }
    }),
  );
  for (const [i, p] of found.entries()) {
    if (!alive[i]) await ctx.db.delete(schema.pages).where(and(eq(schema.pages.siteId, ctx.site.id), eq(schema.pages.url, p.url)));
  }
  return found.filter((_, i) => alive[i]);
}

export function isHowTo(ticket: Ticket): boolean {
  return /\bhow[- ]to\b/i.test(`${ticket.keyword} ${ticket.intent} ${ticket.title}`);
}

/** Rewrites internal links to the site's canonical host (www or not, as in the site URL). */
export function canonicalizeLinks(markdown: string, siteUrl: string): string {
  const canonical = new URL(siteUrl);
  const bare = canonical.hostname.replace(/^www\./, "");
  return markdown.replace(/\]\((https?:\/\/)([^/)\s]+)([^)\s]*)\)/gi, (m, _proto: string, host: string, rest: string) => {
    if (host.toLowerCase().replace(/^www\./, "") !== bare) return m;
    return `](${canonical.protocol}//${canonical.host}${rest})`;
  });
}


export type PagePerformance = {
  url: string;
  days: number;
  clicks: number;
  impressions: number;
  ctr: number;
  /** Average position, weighted by impressions. Null when Search Console gave none. */
  position: number | null;
};

export type PerformanceDiagnosis = "no_data" | "ranking" | "snippet" | "healthy";

/**
 * Why a page gets (or does not get) clicks, read from its own Search Console numbers:
 * - no_data: under 20 impressions, so there is nothing to judge. Keep the title and improve the content.
 * - ranking: the page sits below the first page (position over 10). A new title cannot fix this, the page must answer the search better.
 * - snippet: the page ranks on page one but few people click. The title and meta description are the problem.
 * - healthy: it ranks and gets clicks. Keep the title.
 */
export function diagnosePerformance(p: PagePerformance | null): PerformanceDiagnosis {
  if (!p || p.impressions < 20) return "no_data";
  if (p.position !== null && p.position > 10) return "ranking";
  // Page one but under about 2% CTR at a top-10 position is a weak snippet.
  if (p.ctr < 0.02) return "snippet";
  return "healthy";
}

/** The page address a ticket's article lives at: its own address for a refresh, else the address it was published to. */
export async function ticketLiveUrl(ctx: AgentContext, ticket: Ticket): Promise<string | null> {
  if (ticket.targetUrl) return ticket.targetUrl;
  const [pub] = await ctx.db
    .select({ url: schema.publications.remoteUrl })
    .from(schema.publications)
    .where(and(eq(schema.publications.ticketId, ticket.id), eq(schema.publications.status, "success"), eq(schema.publications.mode, "publish")))
    .orderBy(desc(schema.publications.createdAt))
    .limit(1);
  return pub?.url ?? null;
}

/** The last `days` days of Search Console numbers for the page a ticket's article lives at. Null when Search Console has no row for it. */
export async function pagePerformance(ctx: AgentContext, ticket: Ticket, days = 28): Promise<PagePerformance | null> {
  const url = await ticketLiveUrl(ctx, ticket);
  if (!url) return null;
  const since = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
  const rows = await ctx.db
    .select()
    .from(schema.gscDaily)
    .where(and(eq(schema.gscDaily.siteId, ctx.site.id), eq(schema.gscDaily.page, url), gte(schema.gscDaily.date, since)));
  if (!rows.length) return null;
  const clicks = rows.reduce((n, r) => n + r.clicks, 0);
  const impressions = rows.reduce((n, r) => n + r.impressions, 0);
  const weighted = rows.reduce((n, r) => n + (r.position ?? 0) * r.impressions, 0);
  return { url, days, clicks, impressions, ctr: impressions ? clicks / impressions : 0, position: impressions ? weighted / impressions : null };
}

/**
 * The page's search numbers asked from Search Console right now (last 28 days, ending 3 days ago, the newest full days).
 * The stored daily pull can be days old, so a rewrite reads this first. Falls back to the stored numbers when Search Console is not reachable.
 */
export async function latestPagePerformance(ctx: AgentContext, ticket: Ticket, days = 28): Promise<PagePerformance | null> {
  const url = await ticketLiveUrl(ctx, ticket);
  if (!url) return null;
  const credential = googleCredential(ctx.secrets);
  if (credential && ctx.config.gsc.property) {
    try {
      const rows = await gscQuery(credential, ctx.config.gsc.property, {
        startDate: isoDate(days + 3),
        endDate: isoDate(3),
        dimensions: ["page"],
        rowLimit: 25000,
      });
      const want = url.replace(/\/+$/, "");
      const mine = rows.filter((r) => r.keys[0]?.replace(/\/+$/, "") === want);
      ctx.log(`Read the latest Search Console numbers for ${url}`);
      const clicks = mine.reduce((n, r) => n + r.clicks, 0);
      const impressions = mine.reduce((n, r) => n + r.impressions, 0);
      const weighted = mine.reduce((n, r) => n + r.position * r.impressions, 0);
      if (!mine.length) return null;
      return { url, days, clicks, impressions, ctr: impressions ? clicks / impressions : 0, position: impressions ? weighted / impressions : null };
    } catch (e) {
      ctx.log(`Could not read the latest Search Console numbers, using the stored ones: ${(e as Error).message}`);
    }
  }
  return pagePerformance(ctx, ticket, days);
}

/** One line for the activity log and the page. */
export function describePerformance(p: PagePerformance | null): string {
  if (!p) return "No Search Console data for this page yet.";
  const pos = p.position === null ? "no position" : `average position ${p.position.toFixed(1)}`;
  return `${p.impressions} impressions, ${p.clicks} clicks, ${(p.ctr * 100).toFixed(1)}% CTR, ${pos} in the last ${p.days} days.`;
}

/** The block the writer reads before it rewrites a published page. The rewrite is aimed at the cause the numbers show. */
export function performanceBrief(p: PagePerformance | null, keyword = "the main search"): string {
  const d = diagnosePerformance(p);
  const head = `# Search performance of this page (checked just now)
${describePerformance(p)}`;
  if (d === "no_data") return `${head}
Too little data to judge. Improve the page on its merits and keep the current title unless the title policy says otherwise.`;
  if (d === "healthy") return `${head}
The page ranks and gets clicks. Protect what works: keep the title and the sections that answer the main search. Add only what is missing.`;
  if (d === "snippet")
    return `${head}
Diagnosis: the page ranks on the first page but few people click, so the SNIPPET is the problem. Rewrite the meta title (60 characters or fewer, keyword first, a concrete reason to click such as a number, the year, or who it is for) and the meta description (120 to 160 characters, answer plus a reason to choose this page). Make the first paragraph and TL;DR deliver what the title promises.`;
  return `${head}
Diagnosis: the page ranks below the first page (position over 10), so a new title alone will not earn clicks. The RANKING is the problem. Rewrite the page so it answers the main search better than the pages above it:
- Open with the direct answer (a TL;DR that names the options and the verdict) in the first 100 words.
- Match the search intent: a reader looking for "${keyword}" wants a fair comparison with real criteria, drawbacks and who each option suits.
- Add what the top results lack: first-hand detail from the approved facts, a short decision guide, and answers to related questions in an FAQ.
- Tighten the meta title to 60 characters or fewer with the keyword first, and write a meta description of 120 to 160 characters that gives a reason to click.
- Link to the site's other relevant pages and do not repeat another page of the site that targets the same search.`;
}

/**
 * Search clicks (28 days) of the page a refresh ticket updates, or null when Search Console has no data for it.
 * The sitemap import also creates a pages row with 0 clicks for every URL, so only Search Console rows count as data.
 */
export type PageTraffic = { clicks: number; impressions: number };

/** The target page's 28-day search numbers, or null when there is no search data for it. */
export async function targetPageTraffic(ctx: AgentContext, ticket: Ticket): Promise<PageTraffic | null> {
  if (!ticket.targetUrl) return null;
  const [gsc] = await ctx.db
    .select({ page: schema.gscDaily.page })
    .from(schema.gscDaily)
    .where(and(eq(schema.gscDaily.siteId, ctx.site.id), eq(schema.gscDaily.page, ticket.targetUrl)))
    .limit(1);
  if (!gsc) return null;
  const [row] = await ctx.db
    .select({ clicks: schema.pages.clicks, impressions: schema.pages.impressions })
    .from(schema.pages)
    .where(and(eq(schema.pages.siteId, ctx.site.id), eq(schema.pages.path, urlPath(ticket.targetUrl))))
    .limit(1);
  return row ? { clicks: row.clicks, impressions: row.impressions } : null;
}

/**
 * A refresh keeps its title, H1 and meta title when its page has traffic or ranks: at least one click or impression in 28 days.
 * No search data counts as keep: the ranking is unknown, and a title change could lose clicks (the brief's rule).
 * Only a page with search data and no clicks or impressions may change its title.
 */
export function keepsTitle(isRefresh: boolean, traffic: PageTraffic | null): boolean {
  return isRefresh && (traffic === null || traffic.clicks > 0 || traffic.impressions > 0);
}

/**
 * True when QA text says the page's title, meta title, meta description or H1 has a wrong or invented fact or claim
 * (for example "'Including an All-in-One Option' is an invented product claim that is not in the approved facts").
 */
export function titleFactErrorSaid(texts: string[]): boolean {
  return texts.some((t) => /\b(title|h1|meta description|headline)\b/i.test(t) && /\b(invented|not in the approved|unapproved|not approved|not supported|wrong (product )?(fact|claim))\b/i.test(t));
}

/** Ticket types that only edit links or a snippet. They never change the page's title or meta. */
const LINKS_ONLY_TYPES = ["internal_links", "snippet"];
/** True when the brief itself locks the title and meta ("No title or meta changes", "Links only", "keep the title and meta description exactly"). */
/**
 * The exact title a QA fix or the brief locks ("restore the locked title exactly, 'X'", "keep 'X' exactly").
 * The first text that names one wins.
 */
export function exactTitleIn(texts: string[], opts: { brand?: string; reject?: string[] } = {}): string | null {
  // The opening quote must not sit inside a word (the apostrophe in "writer's" is not a quote), and the closing one must not be followed by a letter.
  const Q = `['"\u2018\u201c]`;
  const E = `['"\u2019\u201d]`;
  const cue = `(?:locked title|brief requires|restore[^'"\u2018\u201c]{0,40}title|keep(?: the)?(?: existing| current)? (?:title|h1)|(?:replace|set) (?:it|the title|the value)[^'"\u2018\u201c]{0,20}\\b(?:with|to)(?: exactly)?)`;
  const L = `(?<![\\p{L}\\p{N}])`;
  const cueRe = new RegExp(cue, "giu");
  const anyRe = new RegExp(`${L}${Q}(.{10,200}?)${E}(?![\\p{L}\\p{N}])`, "gu");
  const rejected = (opts.reject ?? []).map((r) => r.trim().toLowerCase());
  // A title starts with a capital letter or a digit, reads as a title (not a sentence or a note), and is not the draft title QA says is wrong.
  const looksLikeTitle = (t: string) =>
    /^[\p{Lu}\p{N}]/u.test(t) && !/\b(title field|headline read|writer notes?|frontmatter)\b/i.test(t) && !/\.\.\.|\u2026$|\.$|\.\s+\p{Lu}/u.test(t) && !rejected.includes(t.toLowerCase());
  const brand = opts.brand?.trim().toLowerCase();
  const hasBrandSuffix = (t: string) => !!brand && new RegExp(`\\s[\u00b7|\\-\u2013\u2014]\\s*${brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i").test(t);
  // 1) A quoted title that ends with the site's own suffix ("... · AgenticSEO") in a text that talks about the title. This is the locked form, and a wrong current title never has it.
  if (brand) {
    for (const t of texts) {
      if (!/\b(title|h1|headline)\b/i.test(t)) continue;
      for (const m of t.matchAll(anyRe)) {
        const c = m[1].trim();
        if (hasBrandSuffix(c) && looksLikeTitle(c)) return c;
      }
    }
  }
  // 2) The wording cues. Of several quotes after a cue, the one in "instead of 'wrong' ... 'right'" order is the last, so the last valid one is not safe either: take the first that passes the checks.
  for (const t of texts) {
    for (const cm of t.matchAll(cueRe)) {
      // Every quote in the 500 characters after the cue, in order. The first that reads as a title wins.
      for (const m of t.slice(cm.index! + cm[0].length, cm.index! + cm[0].length + 500).matchAll(anyRe)) {
        const c = m[1].trim();
        if (looksLikeTitle(c)) return c;
      }
    }
  }
  return null;
}

/**
 * The exact meta title a QA fix gives ("replace the current meta title with the approved text 'X'"). Set in code after the rewrite, so a kept-title
 * rule or the writer cannot put the old one back. The wrong current title is often quoted first ("still reads 'Y'"), so only a quote that follows an
 * approving cue counts, and the titles in `reject` (the draft's current ones) never do.
 */
export function approvedMetaTitleIn(texts: string[], opts: { reject?: string[]; maxChars?: number } = {}): string | null {
  const Q = `['"\u2018\u201c]`;
  const E = `['"\u2019\u201d]`;
  const rejected = (opts.reject ?? []).map((r) => r.trim().toLowerCase()).filter(Boolean);
  const re = new RegExp(`(?:approved (?:meta title|text|wording|title)|(?:replace|change)\\b[^'"\u2018\u201c]{0,60}\\bwith|(?:set|use|restore)\\b[^'"\u2018\u201c]{0,40})[^'"\u2018\u201c]{0,40}(?<![\\p{L}\\p{N}])${Q}(.{10,160}?)${E}(?![\\p{L}\\p{N}])`, "giu");
  // "replace 'OLD' with 'NEW'": the old text is quoted first, so the new text is the quote after "with".
  const replaceRe = new RegExp(`(?:replace|change)\\s+${Q}[^'"\u2018\u201c\u2019\u201d]{1,200}${E}\\s+with\\s+${Q}(.{10,160}?)${E}(?![\\p{L}\\p{N}])`, "giu");
  for (const t of texts) {
    if (!/\bmeta title\b/i.test(t)) continue;
    const candidates = [...t.matchAll(replaceRe), ...t.matchAll(re)];
    for (const m of candidates) {
      const c = m[1].trim();
      if (!/^[\p{Lu}\p{N}]/u.test(c) || rejected.includes(c.toLowerCase())) continue;
      if (opts.maxChars && c.length > opts.maxChars) continue;
      if (/\b(writer notes?|title field)\b/i.test(c)) continue;
      return c;
    }
  }
  return null;
}

/**
 * Text whose numbers count as approved on top of the approved product facts: the brief (the contract) and what the QA report quotes in its fixes
 * ("add the required worked example: '60 x 89 = 5,340'"). Without this, the reviewer asks for a figure and the numbers check removes it again.
 */
export function extraApprovedText(brief: string, fixes: string[]): string {
  const quoted = fixes.flatMap((f) => [...f.matchAll(/['"\u2018\u201c]([^'"\u2019\u201d]{6,300})['"\u2019\u201d]/g)].map((m) => m[1]));
  return [brief, ...quoted].filter(Boolean).join("\n");
}

export function briefLocksTitle(brief: string): boolean {
  return (
    /\b(no|without any|do not make any|don't make any) (title|meta|h1)\b[^.\n]{0,40}\bchanges?\b/i.test(brief) ||
    /\blinks only\b/i.test(brief) ||
    /\b(do not|don't|never) (change|edit|touch|rewrite)\b[^.\n]{0,40}\b(title|h1|meta)\b/i.test(brief) ||
    /\bkeep (the |this |these )?(existing |current |live )?(title|h1|meta)[^.\n]{0,60}(exact|unchanged|as (it )?is)/i.test(brief) ||
    // "locked title", "the title is locked", "required wording for the title", "title ... must stay"
    LOCK_WORDS.test(brief)
  );
}

/** Words that say a title, H1 or meta is locked. Used on the brief and on QA text, so both ways of saying it count. */
const LOCK_WORDS = /\block(?:ed|s)?[- ](?:the )?(?:title|h1|headline|meta)|\b(?:title|h1|headline|meta(?: title| description)?)\b[^.\n]{0,50}\b(?:is|are|stays?|must (?:stay|remain|be kept)) (?:locked|unchanged|kept)\b|\brequired wording for the (?:locked )?(?:title|h1|meta)|\blocked[- ]title rule/i;
/** True when QA text of an earlier version says this page's title is locked. Whatever the brief's wording, the lock holds from then on. */
export function qaSaysTitleLocked(texts: string[]): boolean {
  return texts.some((t) => LOCK_WORDS.test(t));
}

/**
 * Whether this ticket keeps its page's title, H1 and meta. The traffic rule decides for ordinary refreshes. A links-only ticket
 * always keeps it. Brief and QA title locks no longer apply: the writer may change the title and meta title and description.
 */
export function keepsTitleFor(ticket: { type: string; brief: string }, isRefresh: boolean, traffic: PageTraffic | null, titleFactError = false): boolean {
  // A title QA says has a claim the approved facts do not support is fixed, whatever the traffic: a live page must not keep a false claim.
  if (isRefresh && titleFactError) return false;
  if (isRefresh && LINKS_ONLY_TYPES.includes(ticket.type)) return true;
  return keepsTitle(isRefresh, traffic);
}

/** Ticket types that change links or snippets on a page that already has its own design. They get no automatic cover and no Images check. */
const COVERLESS_TYPES = ["internal_links", "snippet"];
/** Pages of the product itself (home, pricing, security, use cases...). A refresh of one keeps its own design and needs no cover or product screenshot. */
const SITE_PAGE = /^\/?(?:(?:pricing|security|features?|use-cases?|integrations?|about|contact|compare|how-it-works|docs|privacy|terms)(?:\/.*)?)?$/i;
export function isSitePage(targetUrl?: string | null): boolean {
  if (!targetUrl) return false;
  try {
    return SITE_PAGE.test(new URL(targetUrl).pathname.replace(/\/+$/, ""));
  } catch {
    return false;
  }
}
/**
 * Does this ticket need a cover image and a product screenshot? Decided from the page itself:
 * a refresh keeps the design of the page it improves, so it only needs images when the live page already shows some.
 * Everything else (a new article, a landing page) does. When the page cannot be opened, the page address decides.
 */
const imageCache = new Map<string, { at: number; has: boolean | null }>();
export async function ticketNeedsImage(ticket: { type: string; targetUrl: string | null }): Promise<boolean> {
  const staticAnswer = needsCoverImage(ticket.type, ticket.targetUrl);
  if (!staticAnswer || ticket.type !== "refresh" || !ticket.targetUrl) return staticAnswer;
  const hit = imageCache.get(ticket.targetUrl);
  let has = hit && Date.now() - hit.at < 600_000 ? hit.has : undefined;
  if (has === undefined) {
    const page = await fetchPageText(ticket.targetUrl, 1000).catch(() => null);
    has = page ? page.contentImages > 0 : null;
    imageCache.set(ticket.targetUrl, { at: Date.now(), has });
  }
  return has === null ? staticAnswer : has;
}
/**
 * Rule: a /blog/ or /alternatives/ address is an article. Every other page address on the site (templates, tools, pricing, landing pages...) is a page:
 * it gets no article cover, no TL;DR and no FAQ. Without a page address the ticket is a new article.
 */
export function isPageUrl(targetUrl?: string | null): boolean {
  if (!targetUrl) return false;
  try {
    return !/^\/(blog|alternatives)(\/|$)/i.test(new URL(targetUrl).pathname);
  } catch {
    return false;
  }
}
export const needsCoverImage = (ticketType: string, targetUrl?: string | null) =>
  !COVERLESS_TYPES.includes(ticketType) && !(ticketType === "refresh" && isSitePage(targetUrl)) && !isPageUrl(targetUrl);

/** True when the last draft's notes say a screenshot could not be captured: QA and the writer must stop asking for it. */
export const screenshotFailedIn = (notes: string) => /Screenshot failed for|Image not added for/i.test(notes);

/**
 * The meta description a QA report gives word for word ("replace the meta description with exactly 'X'"). Set in code, so the writer
 * cannot keep the old text. Only a text inside the 120 to 160 character range counts, the rule the check itself enforces.
 */
export function approvedMetaDescriptionIn(texts: string[], opts: { reject?: string[]; minChars?: number; maxChars?: number } = {}): string | null {
  const Q = `['"‘“]`;
  const E = `['"’”]`;
  const rejected = (opts.reject ?? []).map((r) => r.trim().toLowerCase()).filter(Boolean);
  const min = opts.minChars ?? 120;
  const max = opts.maxChars ?? 160;
  const re = new RegExp(`\\b(?:with|to)\\s+(?:exactly\\s+|the approved text\\s+)?(?:this text:?\\s*)?${Q}(.{${min},${max + 40}}?)${E}(?![\\p{L}\\p{N}])`, "giu");
  // The newest mention wins: a later fix can correct an earlier one. Quotes in "replace 'old' with 'new'" are read after "with" only.
  let found: string | null = null;
  for (const t of texts) {
    if (!/\bmeta description\b/i.test(t)) continue;
    for (const m of t.matchAll(re)) {
      const c = m[1].trim();
      if (c.length < min || c.length > max || rejected.includes(c.toLowerCase())) continue;
      if (/\b(writer notes?|title field)\b/i.test(c)) continue;
      found = c;
    }
  }
  return found;
}

/**
 * The new H1 and title a QA report gives when it quotes the current title and asks to replace it ("replace 'X · Brand' with exactly 'X'").
 * Used when the title is not locked by the brief: the quoted current title is the one QA says is wrong, so the lock must not restore it.
 */
export function replacedTitleIn(texts: string[], currentTitle: string): string | null {
  const Q = `['"‘“]`;
  const E = `['"’”]`;
  const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();
  const cur = norm(currentTitle);
  if (!cur) return null;
  const re = new RegExp(`\\b(?:replace|change)\\s+(?:the\\s+)?(?:title|h1|headline|title field[^'"‘“]{0,30})?[^'"‘“]{0,40}${Q}(.{10,200}?)${E}\\s*(?:with|to)\\s+(?:exactly\\s+)?(?:this text:?\\s*)?${Q}(.{10,200}?)${E}`, "giu");
  let found: string | null = null;
  for (const t of texts) {
    if (!/\b(title|h1|headline)\b/i.test(t)) continue;
    for (const m of t.matchAll(re)) {
      const from = norm(m[1]);
      const to = m[2].trim();
      if (from !== cur && !cur.startsWith(from)) continue;
      if (!/^[\p{Lu}\p{N}]/u.test(to) || /\.\.\.|…$|\.$/.test(to) || /\b(writer notes?|title field|meta description)\b/i.test(to)) continue;
      found = to;
    }
  }
  return found;
}
