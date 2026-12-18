import { AI_CRAWLERS, assertPublicHost, fetchRobots, judgeCrawler, parseRobots, type CrawlStatus } from "@/lib/crawler-check";
import { applyDuplicateIssues, auditPage, ISSUE_TITLE, type PageAudit, type Severity } from "@/lib/seo/page-audit";

// Crawlers the checker reports on. Search bots decide whether AI answer tools can find and cite a site.
// Training bots only decide whether content may train models: blocking them is a policy choice, not an error.
const SEARCH_CRAWLERS = ["OAI-SearchBot", "PerplexityBot", "Claude-SearchBot", "Googlebot", "Bingbot"] as const;
const TRAINING_CRAWLERS = ["GPTBot", "ClaudeBot", "Google-Extended", "CCBot", "Applebot-Extended", "Meta-ExternalAgent"] as const;
const KEY_CRAWLERS = [...SEARCH_CRAWLERS, ...TRAINING_CRAWLERS] as const;
/** The four search crawlers that the readiness score counts (10 points each). */
const SCORED_CRAWLERS = ["OAI-SearchBot", "PerplexityBot", "Claude-SearchBot", "Googlebot"] as const;

/** The public user-agent token that OpenAI documents for GPTBot. Used only to see whether a firewall answers it differently. */
const AI_USER_AGENT = "GPTBot/1.1 (+https://openai.com/gptbot)";

const AUTHORITY_HOSTS = ["wikidata.org", "wikipedia.org", "linkedin.com", "crunchbase.com", "x.com", "twitter.com", "facebook.com", "instagram.com", "github.com", "youtube.com"];

export type CrawlerSignal = { agent: string; status: CrawlStatus; kind: "search" | "training" };

/** One test question put to an AI assistant, and whether the site was named in the answer. */
/** On-page SEO across the sampled pages, scored with the same audit the core app uses. */
export type OnPageSeo = {
  pages: number;
  average: number;
  issues: { code: string; severity: Severity; pages: number; message: string; fix: string }[];
};

export type PromptCheck = { type: string; prompt: string; named: boolean; cited: boolean; failed?: boolean; competitors: string[] };

/** How many of the answers name each brand, the site first. Same idea as the core app's share table. */
export type BrandShare = { name: string; count: number; you: boolean };

export type PromptVisibility =
  | { status: "done"; engine: string; brand: string; checks: PromptCheck[]; share: BrandShare[] }
  | { status: "skipped"; reason: string };

export type VisibilitySignals = {
  origin: string;
  /** Title and description of the home page, used to write test questions. */
  pageTitle: string;
  pageDescription: string;
  /** The start of the home page's visible text, used to describe the business for the prompt test. */
  pageExcerpt: string;
  /** On-page SEO of up to 25 pages from the sitemap and home page. */
  onPage?: OnPageSeo;
  /** Results of the AI prompt test, when it ran. */
  promptVisibility?: PromptVisibility;
  score: number;
  crawlers: CrawlerSignal[];
  hasTitle: boolean;
  hasDescription: boolean;
  hasH1: boolean;
  hasStructuredData: boolean;
  hasLlmsTxt: boolean;
  /** Size of the home page HTML in kilobytes, before any truncation. */
  homeKb: number;
  /** True when the home page has a canonical link tag. */
  hasCanonical: boolean;
  /** True when the home page asks search engines not to index it. */
  noindex: boolean;
  /** True when the home page sends a Link header that points to a Markdown version (AFDocs discovery). */
  markdownLinkHeader: boolean;
  /** Size of llms.txt in kilobytes. */
  llmsKb: number;
  /** Links in llms.txt, how many point to Markdown (.md), and how many of a sample resolve with 200. */
  llmsLinkCount: number;
  llmsMarkdownLinks: number;
  llmsLinksSampled: number;
  llmsLinksOk: number;
  /** True when the home page is larger than the checker reads, so AI tools may see a cut-off page. */
  homeTruncated: boolean;
  /** Redirects between the address given and the home page. */
  redirectHops: number;
  /** True when the home page answers a request for Markdown with a Markdown content type. */
  markdownServed: boolean;
  /** True when /sitemap.xml exists and lists at least one URL. */
  hasSitemap: boolean;
  /** True when the home page sends a Last-Modified header, so tools can tell how fresh it is. */
  hasLastModified: boolean;

  // llms.txt and crawl access
  /** llms.txt starts with a Markdown title and links to pages. */
  llmsValid: boolean;
  hasLlmsFull: boolean;
  /** Visible words in the first HTML response, before any script runs. */
  htmlWords: number;
  /** Time until the home page sent its response headers, in milliseconds. Null if the request failed. */
  ttfbMs: number | null;
  /** True when the home page answers an AI user agent with an error that a normal visitor does not get. */
  wafBlocksAi: boolean;

  // Sitemap hygiene
  sitemapUrls: number;
  sitemapWithLastmod: number;
  sitemapParamUrls: number;
  sitemapSampled: number;
  sitemapSampleOk: number;

  // Structured data and entities
  jsonLdBlocks: number;
  jsonLdErrors: number;
  schemaTypes: string[];
  hasSameAs: boolean;
  authoritySameAs: string[];
  wikiLinked: boolean;
  hasAuthorSchema: boolean;
  hasPersonCredentials: boolean;
  hasDateModifiedSchema: boolean;
  hasVideoSchema: boolean;

  // Structure and extractability
  hasMain: boolean;
  h1Count: number;
  headingSkip: boolean;
  questionHeadings: number;
  hasTables: boolean;
  tablesWithHeaders: boolean;
  hasLists: boolean;
  /** Visible text as a percentage of the HTML. Low values mean much markup or boilerplate around the content. */
  textPercent: number;

  // Authority and freshness
  externalLinks: number;
  hasDateText: boolean;
  hasLastUpdatedText: boolean;
  hasEditorialLink: boolean;
  staleYears: number[];
  images: number;
  imagesMissingAlt: number;
  videos: number;
  hasVideoTranscript: boolean;
};

export type InspectResult = { ok: true; signals: VisibilitySignals } | { ok: false; error: string };

const MAX_PAGE_BYTES = 800_000;

type Fetched = { status: number; text: string; bytes: number; contentType: string; hops: number; lastModified: boolean; ttfbMs: number; linkHeader: string; bodyFailed?: boolean };
/** Stands in for an optional file that could not be read, so the check treats it as missing instead of failing. */
const NO_RESPONSE: Fetched = { status: 0, text: "", bytes: 0, contentType: "", hops: 0, lastModified: false, ttfbMs: 0, linkHeader: "" };

/** Reads a public https or http URL, following at most three redirects, each on a public host. */
async function getPublic(start: URL, opts: { accept?: string; userAgent?: string; partialOk?: boolean } = {}): Promise<Fetched> {
  let target = start;
  for (let hop = 0; hop < 4; hop++) {
    await assertPublicHost(target.hostname);
    // Each stage gets its own 60 second limit: first the response headers, then the page body.
    const controller = new AbortController();
    let timer = setTimeout(() => controller.abort(), 60_000);
    const began = Date.now();
    let res: Response;
    try {
      res = await fetch(target, {
        redirect: "manual",
        signal: controller.signal,
        headers: { "user-agent": opts.userAgent ?? "AgenticSEO-checker", ...(opts.accept ? { accept: opts.accept } : {}) },
      });
    } catch (e) {
      clearTimeout(timer);
      throw e;
    }
    const ttfbMs = Date.now() - began;
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      clearTimeout(timer);
      target = new URL(res.headers.get("location")!, target);
      continue;
    }
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), 60_000);
    let full = "";
    let bodyFailed = false;
    try {
      full = await res.text();
    } catch (e) {
      // The headers arrived, so the file exists. Only the body was too slow to read.
      if (!opts.partialOk) throw e;
      bodyFailed = true;
    } finally {
      clearTimeout(timer);
    }
    return {
      status: res.status,
      text: full.slice(0, MAX_PAGE_BYTES),
      bytes: new TextEncoder().encode(full).length,
      contentType: res.headers.get("content-type") ?? "",
      hops: hop,
      lastModified: res.headers.has("last-modified"),
      ttfbMs,
      linkHeader: res.headers.get("link") ?? "",
      bodyFailed,
    };
  }
  throw new Error("Too many redirects.");
}

/** Matches a meta tag by its name attribute, whatever the order of attributes. */
function metaContent(html: string, name: string): string {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const n = tag.match(/\bname\s*=\s*["']([^"']*)["']/i);
    if (n?.[1].toLowerCase() !== name) continue;
    const c = tag.match(/\bcontent\s*=\s*["']([^"']*)["']/i);
    if (c?.[1].trim()) return c[1].trim();
  }
  return "";
}

function visibleText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function walkJsonLd(node: unknown, visit: (key: string, value: unknown) => void) {
  if (Array.isArray(node)) return node.forEach((n) => walkJsonLd(n, visit));
  if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      visit(key, value);
      walkJsonLd(value, visit);
    }
  }
}

const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec";
const DATE_TEXT = new RegExp(`\\b(${MONTHS})\\.? \\d{1,2},? 20\\d{2}\\b|\\b20\\d{2}-\\d{2}-\\d{2}\\b`, "i");

/** Reads the structure and text signals from the home page HTML. Pure: no network. */
function analyzeHtml(html: string, host: string) {
  const text = visibleText(html);
  const htmlWords = text ? text.split(" ").length : 0;

  // JSON-LD blocks: count, parse errors, types, sameAs links and author details.
  const ldBlocks = [...html.matchAll(/<script[^>]+type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  let jsonLdErrors = 0;
  const types = new Set<string>();
  const sameAs: string[] = [];
  let hasAuthor = false;
  let hasCredentials = false;
  let hasDateModified = false;
  for (const block of ldBlocks) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(block.trim());
    } catch {
      jsonLdErrors++;
      continue;
    }
    walkJsonLd(parsed, (key, value) => {
      if (key === "@type") for (const t of [value].flat()) if (typeof t === "string") types.add(t);
      if (key === "sameAs") for (const u of [value].flat()) if (typeof u === "string") sameAs.push(u);
      if (key === "author" || key === "reviewedBy") hasAuthor = true;
      if (key === "jobTitle" || key === "knowsAbout" || key === "alumniOf") hasCredentials = true;
      if (key === "dateModified") hasDateModified = true;
    });
  }
  const sameAsHosts = sameAs.map((u) => {
    try {
      return new URL(u).hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  });
  const authoritySameAs = sameAsHosts.filter((h) => AUTHORITY_HOSTS.some((a) => h === a || h.endsWith(`.${a}`)));

  // Headings and semantic structure.
  const levels = [...html.matchAll(/<h([1-6])\b/gi)].map((m) => Number(m[1]));
  const headingSkip = levels.some((lvl, i) => i > 0 && lvl - levels[i - 1] > 1);
  const questionHeadings = [...html.matchAll(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/gi)].filter((m) => {
    const t = m[1].replace(/<[^>]+>/g, "").trim();
    return /\?$/.test(t) || /^(how|what|why|when|which|who|can|is|are|does|do|should)\b/i.test(t);
  }).length;

  // Links.
  const hrefs = [...html.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]);
  const externalLinks = hrefs.filter((h) => /^https?:\/\//i.test(h) && !h.toLowerCase().includes(`//${host}`)).length;
  const hasEditorialLink = hrefs.some((h) => /editorial|fact-?check|corrections|methodology/i.test(h));

  // Freshness: years at least two years old in the title, the H1 or the visible text.
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "";
  const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]?.replace(/<[^>]+>/g, "") ?? "";
  const cutoff = new Date().getFullYear() - 2;
  const staleYears = [
    ...new Set(
      [...`${title} ${h1} ${text}`.matchAll(/\b(20\d{2})\b/g)].map((m) => Number(m[1])).filter((y) => y <= cutoff),
    ),
  ].sort((a, b) => b - a);

  // Media.
  const imgs = html.match(/<img\b[^>]*>/gi) ?? [];
  const videos = (html.match(/<video\b/gi)?.length ?? 0) + (html.match(/youtube(?:-nocookie)?\.com\/embed|player\.vimeo\.com/gi)?.length ?? 0);

  return {
    htmlWords,
    jsonLdBlocks: ldBlocks.length,
    jsonLdErrors,
    schemaTypes: [...types].sort(),
    hasSameAs: sameAs.length > 0,
    authoritySameAs: [...new Set(authoritySameAs)],
    wikiLinked: sameAsHosts.some((h) => h === "wikidata.org" || h === "wikipedia.org" || h.endsWith(".wikipedia.org")),
    hasAuthorSchema: hasAuthor,
    hasPersonCredentials: hasCredentials,
    hasDateModifiedSchema: hasDateModified,
    hasVideoSchema: types.has("VideoObject"),
    hasMain: /<main\b/i.test(html),
    h1Count: levels.filter((l) => l === 1).length,
    headingSkip,
    questionHeadings,
    hasTables: /<table\b/i.test(html),
    tablesWithHeaders: /<th\b/i.test(html),
    hasLists: /<(ul|ol)\b/i.test(html),
    textPercent: html.length ? Math.round((text.length / html.length) * 100) : 0,
    externalLinks,
    hasDateText: DATE_TEXT.test(text),
    hasLastUpdatedText: /\blast (updated|reviewed|modified)\b/i.test(text),
    hasEditorialLink,
    staleYears,
    images: imgs.length,
    imagesMissingAlt: imgs.filter((t) => !/\balt\s*=/i.test(t)).length,
    videos,
    hasVideoTranscript: types.has("VideoObject") || /transcript/i.test(text),
  };
}

/** Reads the public signals that AI answer tools rely on. Saves nothing. */
/** Turns a failed request into a plain-language reason the site owner can act on. */
function explainFetchError(e: unknown): string {
  const name = e instanceof Error ? e.name : "";
  const cause = (e as { cause?: { code?: string } } | null)?.cause;
  const code = cause?.code ?? (e as { code?: string } | null)?.code ?? "";
  if (name === "TimeoutError" || name === "AbortError") {
    return "The website took longer than 60 seconds to respond, so the check stopped. It may be slow right now or blocking automated visits. Try again in a few minutes.";
  }
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") {
    return "We could not find that domain. Check the spelling (for example example.com) and make sure the site is live.";
  }
  if (code.includes("CERT") || code.includes("SSL")) {
    return "The website's security certificate is invalid or expired, so it could not be read safely.";
  }
  if (["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "EHOSTUNREACH", "ENETUNREACH", "UND_ERR_SOCKET"].includes(code)) {
    return "The website refused the connection or is offline. Open it in your browser to confirm it loads, then try again.";
  }
  return "We could not read that website. It may be offline, slow, or blocking automated visits. Open it in your browser to confirm it loads, then try again.";
}

export async function inspectSite(input: string): Promise<InspectResult> {
  const raw = input.trim();
  if (!raw) return { ok: false, error: "Enter your website address." };
  let url: URL;
  try {
    url = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
  } catch {
    return { ok: false, error: "That does not look like a website address." };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { ok: false, error: "Use a web address (http or https)." };
  const origin = `${url.protocol}//${url.host}`;

  try {
    const [robots, home, llms, llmsFull, markdown, sitemap, aiHome] = await Promise.all([
      fetchRobots(origin),
      getPublic(new URL("/", origin)),
      getPublic(new URL("/llms.txt", origin)).catch(() => NO_RESPONSE),
      getPublic(new URL("/llms-full.txt", origin), { partialOk: true }).catch(() => NO_RESPONSE),
      getPublic(new URL("/", origin), { accept: "text/markdown" }).catch(() => NO_RESPONSE),
      getPublic(new URL("/sitemap.xml", origin)).catch(() => NO_RESPONSE),
      getPublic(new URL("/", origin), { userAgent: AI_USER_AGENT }).catch(() => null),
    ]);
    if (!robots.ok) return { ok: false, error: robots.error };
    if (home.status >= 400) return { ok: false, error: `Your home page returned an error (${home.status}). Fix the site, then check again.` };

    const groups = robots.text === null ? [] : parseRobots(robots.text);
    const crawlers: CrawlerSignal[] = AI_CRAWLERS.filter((c) => (KEY_CRAWLERS as readonly string[]).includes(c.agent)).map((c) => ({
      agent: c.agent,
      // "partly" means the home page is open and only some folders are blocked. Those folders are private, so the crawler can still read the site.
      status: ((s) => (s === "partly" ? "allowed" : s))(judgeCrawler(c.agent, groups).status),
      kind: (TRAINING_CRAWLERS as readonly string[]).includes(c.agent) ? "training" : "search",
    }));

    const html = home.text;
    const hasTitle = /<title[^>]*>\s*[^<\s][^<]*<\/title>/i.test(html);
    const hasDescription = metaContent(html, "description").length > 0;
    const hasH1 = /<h1\b[^>]*>[\s\S]*?\S[\s\S]*?<\/h1>/i.test(html);
    const hasStructuredData = /<script[^>]+type\s*=\s*["']application\/ld\+json["']/i.test(html);
    const hasLlmsTxt = llms.status === 200 && llms.text.trim().length > 0 && !llms.text.trimStart().startsWith("<");
    const llmsValid = hasLlmsTxt && /^#\s+\S/m.test(llms.text.trimStart()) && /\[[^\]]+\]\([^)]+\)/.test(llms.text);
    const hasLlmsFull = llmsFull.status === 200 && (llmsFull.bodyFailed === true || (llmsFull.text.trim().length > 0 && !llmsFull.text.trimStart().startsWith("<")));
    const markdownServed = markdown.status === 200 && markdown.contentType.includes("text/markdown");
    const hasSitemap = sitemap.status === 200 && /<loc>/i.test(sitemap.text);

    // Sitemap hygiene: lastmod coverage, parameter URLs, and a small sample of real page responses.
    const locs = [...sitemap.text.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1]);
    const sitemapUrls = hasSitemap ? locs.length : 0;
    const sitemapWithLastmod = hasSitemap ? (sitemap.text.match(/<lastmod>/gi)?.length ?? 0) : 0;
    const sitemapParamUrls = locs.filter((l) => l.includes("?")).length;
    const sample = locs.filter((l) => !l.includes("?") && (() => { try { return new URL(l).host === url.host; } catch { return false; } })()).slice(0, 3);
    const sampled = await Promise.all(sample.map((l) => getPublic(new URL(l)).then((r) => r.status === 200).catch(() => false)));

    // On-page SEO: audit up to 25 pages from the sitemap (plus the home page), six at a time.
    const pageUrls = [
      `${origin}/`,
      ...locs.filter((l) => {
        try {
          const u = new URL(l);
          return u.host === url.host && !l.includes("?") && !/\.(pdf|xml|png|jpe?g|gif|webp|svg|zip)$/i.test(u.pathname);
        } catch {
          return false;
        }
      }),
    ]
      .filter((u, i, all) => all.indexOf(u) === i)
      .slice(0, 25);
    const audited: PageAudit[] = [];
    let nextPage = 0;
    await Promise.all(
      Array.from({ length: 6 }, async () => {
        while (nextPage < pageUrls.length) {
          const u = pageUrls[nextPage++];
          const p = u === `${origin}/` ? home : await getPublic(new URL(u)).catch(() => null);
          if (p && p.status === 200 && p.text) audited.push(auditPage(u, p.text, { status: p.status }));
        }
      }),
    );
    applyDuplicateIssues(audited);
    const issueMap = new Map<string, OnPageSeo["issues"][number]>();
    for (const page of audited) {
      for (const i of page.issues) {
        const cur = issueMap.get(i.code) ?? { code: i.code, severity: i.severity, pages: 0, message: ISSUE_TITLE[i.code] ?? i.message, fix: i.fix };
        cur.pages++;
        issueMap.set(i.code, cur);
      }
    }
    const rank: Record<Severity, number> = { high: 0, medium: 1, low: 2 };
    const onPage: OnPageSeo = {
      pages: audited.length,
      average: audited.length ? Math.round(audited.reduce((n, p) => n + p.score, 0) / audited.length) : 0,
      issues: [...issueMap.values()].sort((a, b) => rank[a.severity] - rank[b.severity] || b.pages - a.pages),
    };

    // llms.txt links: a small sample must resolve, and the links should point to Markdown.
    const llmsLinks = hasLlmsTxt
      ? [...llms.text.matchAll(/\]\((https?:\/\/[^)\s]+|\/[^)\s]*)\)/g)].map((m) => m[1])
      : [];
    const llmsSample = llmsLinks.slice(0, 3).map((l) => new URL(l, origin).toString());
    const llmsSampled = await Promise.all(llmsSample.map((l) => getPublic(new URL(l)).then((r) => r.status === 200).catch(() => false)));

    const analysis = analyzeHtml(html, url.host);
    const wafBlocksAi = aiHome !== null && aiHome.status >= 400 && aiHome.status !== home.status && [403, 429].includes(aiHome.status);

    // Points: key search crawlers 40, title 10, description 10, H1 10, structured data 15, llms.txt 15.
    const crawlerPoints = crawlers.reduce((sum, c) => sum + ((c.status === "allowed" && (SCORED_CRAWLERS as readonly string[]).includes(c.agent)) ? 10 : 0), 0);
    const score =
      crawlerPoints + (hasTitle ? 10 : 0) + (hasDescription ? 10 : 0) + (hasH1 ? 10 : 0) + (hasStructuredData ? 15 : 0) + (hasLlmsTxt ? 15 : 0);

    return {
      ok: true,
      signals: {
        origin,
        pageTitle: (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim(),
        pageDescription: metaContent(html, "description"),
        pageExcerpt: visibleText(html).slice(0, 3000),
        score,
        crawlers,
        hasTitle,
        hasDescription,
        hasH1,
        hasStructuredData,
        hasLlmsTxt,
        homeKb: Math.round(home.bytes / 1024),
        homeTruncated: home.bytes > MAX_PAGE_BYTES,
        redirectHops: home.hops,
        markdownServed,
        hasSitemap,
        hasLastModified: home.lastModified,
        llmsValid,
        hasLlmsFull,
        hasCanonical: /<link\b[^>]*rel\s*=\s*["']canonical["']/i.test(html),
        noindex: metaContent(html, "robots").toLowerCase().includes("noindex"),
        markdownLinkHeader: /text\/markdown/i.test(home.linkHeader),
        llmsKb: Math.round(llms.bytes / 1024),
        llmsLinkCount: llmsLinks.length,
        llmsMarkdownLinks: llmsLinks.filter((l) => /\.md($|[?#])/i.test(l)).length,
        llmsLinksSampled: llmsSampled.length,
        llmsLinksOk: llmsSampled.filter(Boolean).length,
        htmlWords: analysis.htmlWords,
        ttfbMs: home.ttfbMs,
        wafBlocksAi,
        sitemapUrls,
        sitemapWithLastmod,
        sitemapParamUrls,
        onPage,
        sitemapSampled: sampled.length,
        sitemapSampleOk: sampled.filter(Boolean).length,
        jsonLdBlocks: analysis.jsonLdBlocks,
        jsonLdErrors: analysis.jsonLdErrors,
        schemaTypes: analysis.schemaTypes,
        hasSameAs: analysis.hasSameAs,
        authoritySameAs: analysis.authoritySameAs,
        wikiLinked: analysis.wikiLinked,
        hasAuthorSchema: analysis.hasAuthorSchema,
        hasPersonCredentials: analysis.hasPersonCredentials,
        hasDateModifiedSchema: analysis.hasDateModifiedSchema,
        hasVideoSchema: analysis.hasVideoSchema,
        hasMain: analysis.hasMain,
        h1Count: analysis.h1Count,
        headingSkip: analysis.headingSkip,
        questionHeadings: analysis.questionHeadings,
        hasTables: analysis.hasTables,
        tablesWithHeaders: analysis.tablesWithHeaders,
        hasLists: analysis.hasLists,
        textPercent: analysis.textPercent,
        externalLinks: analysis.externalLinks,
        hasDateText: analysis.hasDateText,
        hasLastUpdatedText: analysis.hasLastUpdatedText,
        hasEditorialLink: analysis.hasEditorialLink,
        staleYears: analysis.staleYears,
        images: analysis.images,
        imagesMissingAlt: analysis.imagesMissingAlt,
        videos: analysis.videos,
        hasVideoTranscript: analysis.hasVideoTranscript,
      },
    };
  } catch (e) {
    const message = e instanceof Error ? e.message : "";
    if (message === "That address is not public.") return { ok: false, error: message };
    return { ok: false, error: explainFetchError(e) };
  }
}
