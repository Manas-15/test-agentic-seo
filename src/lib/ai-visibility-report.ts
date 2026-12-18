// Shared by the checker page and the PDF report. Pure data: no Node modules here, so the browser bundle can import it.
// The PDF library loads only when someone asks for a report.
import { Award, Braces, Globe, Heading, Image, MessageSquare, Search, type LucideIcon } from "lucide-react";
import type { VisibilitySignals } from "@/lib/ai-visibility-check";

/** "na" = this tool does not measure it yet. Such checks are shown, but never counted as pass or fail. */
export type Status = "pass" | "warn" | "fail" | "na";

/**
 * AI readiness: can AI bots reach and read the site at all.
 * AEO: answer engines: structure that lets a tool lift a clear, self-contained answer.
 * GEO: generative engine optimisation: trust, freshness and signals that help AI tools cite and recommend the site.
 * SEO: search basics that AI tools also rely on.
 */
export type Category = "AI readiness" | "AEO" | "GEO" | "SEO";

export type VisibilityCheck = { label: string; detail: string; status: Status; fix: string; category: Category };
export type VisibilitySection = { title: string; help: string; icon: LucideIcon; checks: VisibilityCheck[] };

export const CATEGORY_HELP: Record<Category, string> = {
  "AI readiness": "can AI bots reach and read your site at all.",
  AEO: "answer engine optimisation: page structure that lets AI tools lift a clear answer.",
  GEO: "generative engine optimisation: trust, freshness and signals that help AI tools cite and recommend you.",
  SEO: "search basics that AI answer tools also rely on.",
};

const CRAWLER_NAMES: Record<string, string> = {
  "OAI-SearchBot": "ChatGPT search",
  GPTBot: "OpenAI training",
  PerplexityBot: "Perplexity",
  "Claude-SearchBot": "Claude search",
  ClaudeBot: "Anthropic training",
  Googlebot: "Google AI Overviews",
  "Google-Extended": "Gemini training",
  Bingbot: "Bing and Copilot",
  CCBot: "Common Crawl",
  "Applebot-Extended": "Apple Intelligence",
  "Meta-ExternalAgent": "Meta AI",
};

const check = (label: string, status: Status, detail: string, fix: string, category: Category): VisibilityCheck => ({ label, status, detail, fix, category });
const yesNo = (ok: boolean, yes: string, no: string) => (ok ? yes : no);
const NA = "Needs live AI answer tests";

/** Groups the signals under seven sections. Checks this tool cannot measure yet stay visible as "Not checked yet". */
export function buildSections(r: VisibilitySignals): VisibilitySection[] {
  // Section 1: crawler access and technical discoverability
  const crawlers: VisibilityCheck[] = r.crawlers.map((c) => {
    const label = `${CRAWLER_NAMES[c.agent] ?? c.agent} (${c.agent})`;
    if (c.status === "allowed") return check(label, "pass", "Allowed to read your pages", "", "AI readiness");
    if (c.status === "partly") return check(label, "warn", "Only partly allowed", `Open robots.txt and allow ${c.agent} to read the pages you want cited.`, "AI readiness");
    if (c.kind === "training")
      return check(label, "warn", "Blocked (training crawler)", `Keep this block only if you do not want ${c.agent} to use your content for training.`, "AI readiness");
    return check(label, "fail", "Blocked from reading your pages", `Remove the rule that blocks ${c.agent} in robots.txt.`, "AI readiness");
  });

  const llmsLabel = r.hasLlmsTxt ? (r.llmsValid ? "Found, valid format" : "Found, not in llms.txt format") : "Missing";
  const llms = check(
    "llms.txt file",
    r.hasLlmsTxt ? (r.llmsValid ? "pass" : "warn") : "fail",
    llmsLabel,
    "Publish /llms.txt that starts with a # title, gives a short summary and links to your key pages in Markdown.",
    "AI readiness",
  );
  const llmsFull = check(
    "llms-full.txt file",
    r.hasLlmsFull ? "pass" : "warn",
    yesNo(r.hasLlmsFull, "Found", "Missing"),
    "Optionally publish /llms-full.txt with the full text of your key pages.",
    "AI readiness",
  );
  // AFDocs (Agent-Friendly Documentation Spec) checks for llms.txt and Markdown discovery.
  const llmsSize = !r.hasLlmsTxt
    ? check("llms.txt size (AFDocs)", "na", "No llms.txt to check", "", "AI readiness")
    : check(
        "llms.txt size (AFDocs)",
        r.llmsKb <= 50 ? "pass" : "warn",
        `${r.llmsKb} KB`,
        "Keep llms.txt under 50 KB, so agents do not truncate it. Move detail into the linked pages.",
        "AI readiness",
      );
  const llmsLinksCheck = !r.hasLlmsTxt || r.llmsLinkCount === 0
    ? check("llms.txt links resolve (AFDocs)", "na", "No links in llms.txt", "", "AI readiness")
    : check(
        "llms.txt links resolve (AFDocs)",
        r.llmsLinksOk === r.llmsLinksSampled ? "pass" : "warn",
        `${r.llmsLinksOk} of ${r.llmsLinksSampled} sampled links return 200`,
        "Fix or remove llms.txt links that do not return 200.",
        "AI readiness",
      );
  const llmsMarkdown = !r.hasLlmsTxt || r.llmsLinkCount === 0
    ? check("llms.txt links point to Markdown (AFDocs)", "na", "No links in llms.txt", "", "AEO")
    : check(
        "llms.txt links point to Markdown (AFDocs)",
        r.llmsMarkdownLinks === r.llmsLinkCount ? "pass" : "warn",
        `${r.llmsMarkdownLinks} of ${r.llmsLinkCount} links end in .md`,
        "Link to Markdown versions of your key pages (.md) where you can, so agents read clean text.",
        "AEO",
      );
  const mdDiscovery = check(
    "Markdown discovery header (AFDocs)",
    r.markdownLinkHeader ? "pass" : "warn",
    yesNo(r.markdownLinkHeader, "Link header points to Markdown", "Not advertised"),
    'Send a Link header with rel="alternate" type="text/markdown" on the home page, so agents can find the Markdown version.',
    "AI readiness",
  );
  const noindex = check(
    "Indexing allowed (no noindex)",
    r.noindex ? "fail" : "pass",
    yesNo(!r.noindex, "No noindex on the home page", "Home page has noindex"),
    "Remove noindex from the home page if you want search engines and AI search to find it.",
    "SEO",
  );
  const words = r.htmlWords;
  const js = check(
    "Text in the first HTML response",
    words >= 150 ? "pass" : words >= 40 ? "warn" : "fail",
    `${words} words before any script runs`,
    "Render key text, links and metadata on the server, so crawlers that skip JavaScript still see them.",
    "AI readiness",
  );
  const sitemap = check(
    "sitemap.xml",
    r.hasSitemap ? "pass" : "fail",
    r.hasSitemap ? `Found, lists ${r.sitemapUrls} pages` : "Missing",
    "Publish /sitemap.xml listing the pages you want AI tools to find.",
    "SEO",
  );
  const lastmod = !r.hasSitemap
    ? check("Sitemap lastmod dates", "na", "No sitemap to check", "", "SEO")
    : check(
        "Sitemap lastmod dates",
        r.sitemapUrls > 0 && r.sitemapWithLastmod >= r.sitemapUrls ? "pass" : r.sitemapWithLastmod > 0 ? "warn" : "fail",
        `${r.sitemapWithLastmod} of ${r.sitemapUrls} URLs have lastmod`,
        "Add accurate <lastmod> dates to each sitemap URL, so bots can find fresh pages first.",
        "SEO",
      );
  const params = check(
    "Parameterised URLs in sitemap",
    r.sitemapParamUrls === 0 ? "pass" : "warn",
    r.sitemapParamUrls === 0 ? "None" : `${r.sitemapParamUrls} URLs with ?`,
    "Remove URLs with query strings from the sitemap and list only the clean page address.",
    "SEO",
  );
  const statusCodes = !r.hasSitemap
    ? check("Sitemap URLs return 200", "na", "No sitemap to check", "", "SEO")
    : r.sitemapSampled === 0
      ? check("Sitemap URLs return 200", "na", "No same-site URLs to sample", "", "SEO")
      : check(
          "Sitemap URLs return 200",
          r.sitemapSampleOk === r.sitemapSampled ? "pass" : "warn",
          `${r.sitemapSampleOk} of ${r.sitemapSampled} sampled URLs return 200`,
          "Fix sitemap pages that return errors, or remove them from the sitemap.",
          "SEO",
        );
  const redirects = check(
    "Redirects to the home page",
    r.redirectHops === 0 ? "pass" : "warn",
    r.redirectHops === 0 ? "None" : `${r.redirectHops} redirect${r.redirectHops === 1 ? "" : "s"}`,
    "Link to the final address directly, so AI tools do not follow a redirect chain.",
    "SEO",
  );
  const pub = check("Home page is public", "pass", "Loads without sign-in", "", "AI readiness");
  const ttfb = r.ttfbMs === null
    ? check("Server response time (TTFB)", "na", "Not measured", "", "AI readiness")
    : check(
        "Server response time (TTFB)",
        r.ttfbMs <= 800 ? "pass" : r.ttfbMs <= 1800 ? "warn" : "fail",
        `${r.ttfbMs} ms to first byte`,
        "Speed up the server or cache the home page. Slow responses can time out for AI crawlers.",
        "AI readiness",
      );
  const waf = check(
    "Firewall and rate limits for AI bots",
    r.wafBlocksAi ? "fail" : "pass",
    r.wafBlocksAi ? "Returns an error to AI crawlers" : "Answers AI crawlers like any visitor",
    "Check your CDN or firewall rules (for example Cloudflare bot rules) so AI crawler user agents are not blocked with 403 or 429.",
    "AI readiness",
  );

  // Section 2: structured data and entities
  const jsonLd = !r.hasStructuredData
    ? check("Structured data (JSON-LD)", "fail", "Missing", "Add Organization or WebSite JSON-LD markup to the home page.", "AEO")
    : r.jsonLdErrors > 0
      ? check("Structured data (JSON-LD)", "fail", `${r.jsonLdErrors} of ${r.jsonLdBlocks} blocks do not parse`, "Fix the JSON syntax, so every JSON-LD block is valid.", "AEO")
      : check("Structured data (JSON-LD)", "pass", `${r.jsonLdBlocks} valid block${r.jsonLdBlocks === 1 ? "" : "s"}`, "", "AEO");
  const sameAs = r.authoritySameAs.length > 0
    ? check("Entity links (sameAs)", "pass", `Links to ${r.authoritySameAs.length} trusted profile${r.authoritySameAs.length === 1 ? "" : "s"}`, "", "GEO")
    : check(
        "Entity links (sameAs)",
        r.hasSameAs ? "warn" : "fail",
        r.hasSameAs ? "Links only to other sites" : "No sameAs links",
        "Add sameAs links in your Organization schema to LinkedIn, Crunchbase, your social profiles and Wikidata.",
        "GEO",
      );
  const CONTENT_TYPES = ["FAQPage", "HowTo", "Article", "TechArticle", "Product", "SoftwareApplication", "Review", "AggregateRating"];
  const found = r.schemaTypes.filter((t) => CONTENT_TYPES.includes(t));
  const contentSchema = found.length > 0
    ? check("Content-specific schema", "pass", `Found: ${found.join(", ")}`, "", "AEO")
    : check(
        "Content-specific schema",
        "warn",
        "None on the home page",
        "Add the schema that fits each page: FAQPage for Q&A, Article for posts, Product or SoftwareApplication for offers, Review for ratings.",
        "AEO",
      );
  const author = r.hasAuthorSchema && r.hasPersonCredentials
    ? check("Author and reviewer attribution", "pass", "Author with credentials", "", "GEO")
    : check(
        "Author and reviewer attribution",
        "warn",
        r.hasAuthorSchema ? "Author named, no credentials" : "None on the home page",
        "Link author and reviewedBy to a Person with jobTitle, knowsAbout and alumniOf.",
        "GEO",
      );

  // Section 3: content structure and extractability
  const title = check("Page title", r.hasTitle ? "pass" : "fail", yesNo(r.hasTitle, "Found", "Missing"), "Add a short, clear title tag to the home page.", "SEO");
  const canonical = check(
    "Canonical tag",
    r.hasCanonical ? "pass" : "warn",
    yesNo(r.hasCanonical, "Found", "Missing"),
    "Add a rel=canonical link to the home page with its preferred address, so duplicates do not split the signals.",
    "SEO",
  );
  const description = check(
    "Meta description",
    r.hasDescription ? "pass" : "fail",
    yesNo(r.hasDescription, "Found", "Missing"),
    "Add a meta description that summarises the page in one or two sentences.",
    "SEO",
  );
  const h1 = check(
    "H1 heading",
    r.hasH1 ? "pass" : "fail",
    yesNo(r.hasH1, "Found", "Missing"),
    "Give the home page one clear H1 heading that names what the site offers.",
    "AEO",
  );
  const answers = check(
    "Answer-first question headings",
    r.questionHeadings > 0 ? "pass" : "warn",
    r.questionHeadings > 0 ? `${r.questionHeadings} question headings` : "No question headings",
    "Use question headings (H2 or H3) and answer each in 40 to 60 words right after it.",
    "AEO",
  );
  const semanticIssues = [!r.hasMain && "no <main>", r.h1Count !== 1 && `${r.h1Count} H1 headings`, r.headingSkip && "skipped heading levels"].filter(Boolean);
  const semantic = check(
    "Semantic HTML hierarchy",
    semanticIssues.length === 0 ? "pass" : "warn",
    semanticIssues.length === 0 ? "main, one H1, no skipped levels" : semanticIssues.join(", "),
    "Wrap the content in <main>, use one H1, and never skip from H2 to H4.",
    "AEO",
  );
  const selfContained = check("Self-contained paragraphs", "na", "Needs a read of each page", "", "AEO");
  const tables = r.tablesWithHeaders
    ? check("Comparison tables and lists", "pass", "Table with header cells", "", "AEO")
    : check(
        "Comparison tables and lists",
        "warn",
        r.hasTables ? "Table without <th> headers" : r.hasLists ? "Lists, but no comparison table" : "None on the home page",
        "Use a table with <th> headers for pricing, features, pros and cons, so AI tools read each column label.",
        "AEO",
      );
  const ratio = check(
    "Text-to-HTML ratio",
    r.textPercent >= 15 ? "pass" : r.textPercent >= 8 ? "warn" : "fail",
    `${r.textPercent}% of the HTML is visible text`,
    "Cut navigation, pop-ups and scripts around the main content, so the text stands out.",
    "AEO",
  );
  const markdown = check(
    "Markdown version of the home page",
    r.markdownServed ? "pass" : "warn",
    yesNo(r.markdownServed, "Served as Markdown", "Not served"),
    "Serve Markdown when a request asks for text/markdown, so AI tools can read the page without HTML noise.",
    "AEO",
  );
  const size = check(
    "Home page size",
    r.homeTruncated ? "warn" : "pass",
    r.homeTruncated ? `${r.homeKb} KB, too large` : `${r.homeKb} KB`,
    "Trim the home page HTML. AI tools may read only part of a very large page.",
    "AI readiness",
  );

  // Section 4: authority and citation signals
  const stats = check("Original data and statistics", "na", "Needs a read of your content", "", "GEO");
  const links = check(
    "Inline citations and outbound links",
    r.externalLinks > 0 ? "pass" : "warn",
    r.externalLinks > 0 ? `${r.externalLinks} external links` : "No links to other sources",
    "Link to the primary sources behind your claims, so AI tools can check them.",
    "GEO",
  );
  const trust = r.hasDateText || r.hasLastUpdatedText
    ? check(
        "Visible authorship, dates and editorial policy",
        r.hasEditorialLink && (r.hasDateText || r.hasLastUpdatedText) ? "pass" : "warn",
        [r.hasDateText || r.hasLastUpdatedText ? "Dates found" : "", r.hasEditorialLink ? "editorial page linked" : "no editorial page linked"].filter(Boolean).join(", "),
        "Show author bios, publication dates, a Last updated line and an editorial or fact-checking policy page.",
        "GEO",
      )
    : check(
        "Visible authorship, dates and editorial policy",
        "fail",
        "No dates found",
        "Show author bios, publication dates, a Last updated line and an editorial or fact-checking policy page.",
        "GEO",
      );
  const coOccurrence = check("Brand co-occurrence with category terms", "na", "Needs your target keywords", "", "GEO");

  // Section 5: off-site presence
  const knowledge = check(
    "Wikidata or Wikipedia link",
    r.wikiLinked ? "pass" : "warn",
    yesNo(r.wikiLinked, "Linked from your structured data", "Not linked from your structured data"),
    "If your brand has a Wikidata item or Wikipedia article, link it with sameAs in your Organization schema.",
    "GEO",
  );
  const panel = check("Google Knowledge Panel", "na", "Needs a Google search for your brand", "", "GEO");
  const community = check("High-trust community mentions", "na", "Needs a search of Reddit, Quora, GitHub, G2, Capterra and Trustpilot", "", "GEO");
  const pr = check("Digital PR and earned media", "na", "Needs a backlink and mention search", "", "GEO");

  // Section 6: live AI testing (all unmeasured by this tool)
  const liveChecks = [
    "Brand recall and mention rate",
    "Source citation rate",
    "Sentiment and framing",
    "Competitor share of voice",
    "Hallucination and accuracy check",
  ].map((label) => check(label, "na", NA, "", "GEO"));

  // Section 7: multimodal and freshness
  const stale = check(
    "Outdated years in titles and copy",
    r.staleYears.length === 0 ? "pass" : "warn",
    r.staleYears.length === 0 ? "None older than two years" : `Old years: ${r.staleYears.slice(0, 4).join(", ")}`,
    "Update titles and copy that show old years, or remove the year.",
    "GEO",
  );
  const modified = check(
    "Last-Modified header",
    r.hasLastModified ? "pass" : "warn",
    yesNo(r.hasLastModified, "Sent", "Missing"),
    "Send a Last-Modified header so AI tools can judge how fresh the page is.",
    "GEO",
  );
  const dateModified = check(
    "dateModified in schema",
    r.hasDateModifiedSchema ? "pass" : "warn",
    yesNo(r.hasDateModifiedSchema, "Found", "Missing"),
    "Add dateModified to your JSON-LD and keep it current.",
    "GEO",
  );
  const alt = r.images === 0
    ? check("Image alt text", "pass", "No images on the home page", "", "SEO")
    : check(
        "Image alt text",
        r.imagesMissingAlt === 0 ? "pass" : "warn",
        r.imagesMissingAlt === 0 ? `All ${r.images} images have alt` : `${r.imagesMissingAlt} of ${r.images} images missing alt`,
        "Add descriptive alt text to every image, so AI tools understand charts and product photos.",
        "SEO",
      );
  const captions = check("Image context and captions", "na", "Needs a page-level read", "", "SEO");
  const video = r.videos === 0
    ? check("Video transcripts", "pass", "No video on the home page", "", "AEO")
    : check(
        "Video transcripts",
        r.hasVideoTranscript ? "pass" : "warn",
        r.hasVideoTranscript ? "Transcript or VideoObject found" : "Video without transcript",
        "Add a full transcript, and VideoObject schema with hasPart clips, so AI tools can index the spoken points.",
        "AEO",
      );

  // On-page SEO across the sampled pages: one check for the average, then the most common issues.
  const onPageChecks: VisibilityCheck[] = [];
  if (r.onPage && r.onPage.pages > 0) {
    const o = r.onPage;
    onPageChecks.push(
      check(
        `Average on-page score, ${o.pages} page${o.pages === 1 ? "" : "s"} checked`,
        o.average >= 80 ? "pass" : o.average >= 50 ? "warn" : "fail",
        `${o.average}/100 average`,
        "Fix the issues below, starting with the serious ones.",
        "SEO",
      ),
    );
    for (const i of o.issues.slice(0, 8)) {
      onPageChecks.push(
        check(i.message, i.severity === "high" ? "fail" : "warn", `${i.pages} page${i.pages === 1 ? "" : "s"}`, i.fix, "SEO"),
      );
    }
  }

  return [
    {
      title: "AI Crawler Access & Technical Discoverability",
      help: "Whether AI bots can reach, read and crawl your site.",
      icon: Search,
      checks: [...crawlers, llms, llmsFull, llmsSize, llmsLinksCheck, llmsMarkdown, mdDiscovery, js, sitemap, lastmod, params, statusCodes, redirects, noindex, pub, ttfb, waf],
    },
    {
      title: "Structured Data & Entity Clarity",
      help: "Machine-readable facts about who you are and what each page covers.",
      icon: Braces,
      checks: [jsonLd, sameAs, contentSchema, author],
    },
    {
      title: "Content Structure & Extractability",
      help: "How easily AI tools can split the page into clear, quotable pieces.",
      icon: Heading,
      checks: [title, description, canonical, h1, answers, semantic, selfContained, tables, ratio, markdown, size],
    },
    // Only when pages were audited, so an empty section never shows.
    ...(onPageChecks.length
      ? [
          {
            title: "On-Page SEO Across Your Pages",
            help: "Titles, descriptions, headings, images and links on the pages the sitemap lists, scored with the same audit as the app.",
            icon: Heading,
            checks: onPageChecks,
          },
        ]
      : []),
    {
      title: "Authority, E-E-A-T & Citation Signals",
      help: "Sources, authors and trust signals that AI tools use to choose what to cite.",
      icon: Award,
      checks: [stats, links, trust, coOccurrence],
    },
    {
      title: "Off-Site & Third-Party Presence",
      help: "Whether trusted sites describe your brand. The free checker reads only your home page for these.",
      icon: Globe,
      checks: [knowledge, panel, community, pr],
    },
    {
      title: "Live AI Citation & Share-of-Voice Testing",
      help: "Tests against live AI answers. The free checker does not run these yet.",
      icon: MessageSquare,
      checks: liveChecks,
    },
    {
      title: "Multimodal & Freshness Signals",
      help: "Whether dates, images and videos help AI tools judge and understand the page.",
      icon: Image,
      checks: [stale, modified, dateModified, alt, captions, video],
    },
  ];
}

export type PlanItem = { month: 1 | 2 | 3; category: Category; action: string; why: string };

/**
 * Builds the three-month plan from the checks that fail or only partly pass.
 * Month 1 fixes access and basics (AI readiness, SEO). Month 2 fixes answer structure (AEO). Month 3 covers trust, freshness and measurement (GEO).
 */
export function buildActionPlan(sections: VisibilitySection[]): PlanItem[] {
  const all = sections.flatMap((s) => s.checks);
  const items: PlanItem[] = [];
  for (const c of all) {
    if (c.status !== "fail" && c.status !== "warn") continue;
    const month: 1 | 2 | 3 = c.category === "AI readiness" || c.category === "SEO" ? 1 : c.category === "AEO" ? 2 : 3;
    items.push({ month, category: c.category, action: c.fix || `Review: ${c.label}.`, why: `${c.label}: ${c.detail}` });
  }
  // Failures first inside each month.
  const failFirst = (x: PlanItem) => all.some((c) => c.status === "fail" && c.fix === x.action) ? 0 : 1;
  items.sort((a, b) => a.month - b.month || failFirst(a) - failFirst(b));

  const passing = all.filter((c) => c.status === "pass" && c.fix === "" && c.label !== "Home page is public").map((c) => c.label);
  items.push(
    { month: 1, category: "AI readiness", action: "Run the checker again after each fix to confirm the score has risen.", why: "Keeps the plan honest." },
    {
      month: 2,
      category: "AEO",
      action: "Open your top 5 pages. Make the first two sentences answer the main question, and add a short FAQ with the questions buyers ask.",
      why: "AI answer tools lift short, self-contained answers.",
    },
    {
      month: 3,
      category: "GEO",
      action: "Each month, ask ChatGPT, Gemini, Perplexity, Claude and Google AI Mode 10 questions your buyers ask. Note whether your brand is named and which pages are cited.",
      why: "The checker measures readiness, not mentions.",
    },
    {
      month: 3,
      category: "GEO",
      action: "Update the date and facts on your key pages every quarter, and keep dateModified current.",
      why: "Freshness helps AI tools choose which source to trust.",
    },
  );
  if (passing.length > 0) {
    items.push({ month: 3, category: "AI readiness", action: `Keep these in place: ${passing.join(", ")}.`, why: "These checks already pass." });
  }
  return items;
}
const MONTH_GOALS: Record<1 | 2 | 3, string> = {
  1: "Month 1: open the doors. Make sure AI bots can reach the site and the basics are in place.",
  2: "Month 2: make answers easy to lift. Structure each page so AI tools can quote it clearly.",
  3: "Month 3: build trust, keep it current and measure. Check whether AI tools cite you, and keep pages fresh.",
};

const MONTH_TITLE: Record<1 | 2 | 3, string> = {
  1: "Month 1  |  Open the doors",
  2: "Month 2  |  Make answers easy to lift",
  3: "Month 3  |  Build trust and keep it current",
};

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const M = 40;
const CONTENT_W = PAGE_W - M * 2;
/** Lowest height a row may reach. The footer sits below it. */
const BOTTOM = M + 16;

type PdfFont = import("pdf-lib").PDFFont;
type PdfPage = import("pdf-lib").PDFPage;
type Rgb = ReturnType<typeof import("pdf-lib").rgb>;

/**
 * Overall score: the average of five parts, each out of 100 — prompt visibility, competitors (share of named answers),
 * AEO, GEO and SEO. A part with nothing measured is left out, and the rest are averaged.
 */
function overallScore(r: VisibilitySignals, all: VisibilityCheck[]): { overall: number; parts: { label: string; value: number }[] } {
  const pct = (n: number, d: number) => Math.round((n / d) * 100);
  const area = (cat: Category) => {
    const m = all.filter((c) => c.category === cat && c.status !== "na");
    return m.length ? { value: pct(m.filter((c) => c.status === "pass").length, m.length) } : null;
  };
  const parts: { label: string; value: number }[] = [];
  const pv = r.promptVisibility;
  if (pv && pv.status === "done") {
    const ran = pv.checks.filter((c) => !c.failed);
    if (ran.length) parts.push({ label: "Prompt visibility", value: pct(ran.filter((c) => c.named).length, ran.length) });
    const total = pv.share.reduce((n, s) => n + s.count, 0);
    const you = pv.share.find((s) => s.you)?.count ?? 0;
    if (total > 0) parts.push({ label: "Competitors", value: pct(you, total) });
  }
  for (const cat of ["AEO", "GEO", "SEO"] as const) {
    const a = area(cat);
    if (a) parts.push({ label: cat, value: a.value });
  }
  const overall = parts.length ? Math.round(parts.reduce((n, p) => n + p.value, 0) / parts.length) : 0;
  return { overall, parts };
}

/** Plain-language summary for the first page. Written for the site owner, not for a developer. */
function plainSummary(r: VisibilitySignals, sections: VisibilitySection[], overall: number): string[] {
  const total = r.crawlers.length;
  const allowed = r.crawlers.filter((c) => c.status === "allowed").length;
  const label = overall >= 81 ? "good" : overall >= 51 ? "fair" : "low";
  const lines = [`Your overall score is ${overall} out of 100, which is ${label}.`];
  if (allowed !== total) lines.push(`${allowed} of ${total} AI crawlers can read your site. Unblocking the others lets more AI tools find you.`);
  const scored = sections
    .map((s) => {
      const m = s.checks.filter((c) => c.status !== "na");
      return { title: s.title, pct: m.length ? Math.round((m.filter((c) => c.status === "pass").length / m.length) * 100) : 100 };
    })
    .sort((a, b) => a.pct - b.pct);
  if (scored[0]) lines.push(`Your weakest area is ${scored[0].title.toLowerCase()}, at ${scored[0].pct}% passed.`);
  const toFix = sections.flatMap((s) => s.checks).filter((c) => c.status === "fail" || c.status === "warn").length;
  lines.push(`${toFix} checks need attention.`);
  return lines;
}

/**
 * Lays the report out on as many pages as it needs: a cover summary, the detailed results grouped by area,
 * then the three-month action plan on new pages. Nothing is shrunk to fit a page count.
 */
async function renderReport(r: VisibilitySignals, generatedAt: Date, logo?: Uint8Array): Promise<{ bytes: Uint8Array; pages: number }> {
  const { PDFDocument, PDFName, PDFString, StandardFonts, rgb, LineCapStyle, moveTo, lineTo, appendBezierCurve, closePath, fill, stroke, fillAndStroke, setFillingRgbColor, setStrokingRgbColor, setLineWidth } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  doc.setTitle(`AI Visibility Report: ${r.origin}`);
  doc.setSubject("AI readiness, AEO, GEO and SEO checks with a three-month action plan");
  doc.setAuthor("AgenticSEO");
  doc.setProducer("AgenticSEO");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const italic = await doc.embedFont(StandardFonts.HelveticaOblique);
  const logoImage = logo ? await doc.embedPng(logo).catch(() => null) : null;

  const C = {
    brand: rgb(0.165, 0.361, 0.224),
    brandMid: rgb(0.2, 0.439, 0.275),
    green: rgb(0.247, 0.576, 0.376),
    mint: rgb(0.545, 0.8, 0.608),
    tint: rgb(0.945, 0.97, 0.95),
    zebra: rgb(0.972, 0.978, 0.975),
    head: rgb(0.945, 0.955, 0.95),
    ink: rgb(0.11, 0.14, 0.13),
    muted: rgb(0.42, 0.46, 0.44),
    line: rgb(0.87, 0.89, 0.88),
    white: rgb(1, 1, 1),
    amber: rgb(0.85, 0.47, 0.02),
    red: rgb(0.86, 0.15, 0.15),
  };
  const STATUS = {
    pass: { bg: rgb(0.82, 0.96, 0.89), dark: rgb(0.02, 0.37, 0.27), word: "PASS" },
    warn: { bg: rgb(0.99, 0.95, 0.78), dark: rgb(0.57, 0.25, 0.05), word: "WARN" },
    fail: { bg: rgb(0.99, 0.89, 0.89), dark: rgb(0.6, 0.11, 0.11), word: "FAIL" },
    na: { bg: rgb(0.92, 0.93, 0.93), dark: rgb(0.3, 0.33, 0.32), word: "NOT CHECKED" },
  } as const;
  // Bands: 81-100 green, 51-80 orange, 0-50 red.
  const colorFor = (p: number) => (p >= 81 ? C.green : p >= 51 ? C.amber : C.red);
  const host = r.origin.replace(/^https?:\/\//, "");

  // WinAnsi (the standard font encoding) cannot draw every character, so swap the rare ones for "?".
  // Curly quotes and dashes become plain ones first, so "Richmond's" does not print as "Richmond?s".
  const clean = (s: string) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, "?");
  const fit = (s: string, f: PdfFont, size: number, maxW: number) => {
    const t = clean(s);
    if (f.widthOfTextAtSize(t, size) <= maxW) return t;
    let u = t;
    while (u.length > 1 && f.widthOfTextAtSize(`${u}..`, size) > maxW) u = u.slice(0, -1);
    return `${u}..`;
  };
  const wrap = (s: string, f: PdfFont, size: number, maxW: number): string[] => {
    const lines: string[] = [];
    let current = "";
    for (const word of clean(s).split(" ")) {
      const next = current ? `${current} ${word}` : word;
      if (f.widthOfTextAtSize(next, size) > maxW && current) {
        lines.push(current);
        current = word;
      } else current = next;
    }
    if (current) lines.push(current);
    return lines;
  };

  let page!: PdfPage;
  let y = 0;
  /** Set while a table runs, so a page break repeats that table's column header. */
  let repeatHeader: (() => void) | null = null;
  const newPage = () => {
    page = doc.addPage([PAGE_W, PAGE_H]);
    pages.push(page);
    if (pages.length > 1) {
      // Running header on every page after the cover: small logo, title, and a rule.
      if (logoImage) page.drawImage(logoImage, { x: M, y: PAGE_H - 46, width: 16, height: 16 });
      // Text baselines sit on the logo's centre (logo spans PAGE_H-46 to PAGE_H-30).
      text("AgenticSEO", M + (logoImage ? 22 : 0), PAGE_H - 41.5, 9, bold, C.brand);
      textRight(`AI Visibility Report  |  ${host}`, PAGE_W - M, PAGE_H - 41, 7.5, font, C.muted);
      page.drawLine({ start: { x: M, y: PAGE_H - 52 }, end: { x: PAGE_W - M, y: PAGE_H - 52 }, thickness: 0.6, color: C.line });
      y = PAGE_H - 52 - 18;
    } else y = PAGE_H - M - 6;
    repeatHeader?.();
  };
  const pages: PdfPage[] = [];
  const ensure = (h: number) => {
    if (y - h < BOTTOM) newPage();
  };
  const text = (s: string, x: number, baseline: number, size: number, f: PdfFont = font, color: Rgb = C.ink) =>
    page.drawText(clean(s), { x, y: baseline, size, font: f, color });
  const textRight = (s: string, right: number, baseline: number, size: number, f: PdfFont = font, color: Rgb = C.ink) =>
    text(s, right - f.widthOfTextAtSize(clean(s), size), baseline, size, f, color);
  const textCenter = (s: string, cx: number, baseline: number, size: number, f: PdfFont = font, color: Rgb = C.ink) =>
    text(s, cx - f.widthOfTextAtSize(clean(s), size) / 2, baseline, size, f, color);
  /** Wrapped paragraph across the full content width. Moves y down. */
  const paragraph = (s: string, size: number, color: Rgb, f: PdfFont = font) => {
    const lh = size * 1.32;
    for (const line of wrap(s, f, size, CONTENT_W)) {
      ensure(lh);
      text(line, M, y - size, size, f, color);
      y -= lh;
    }
  };
  /** Rounded rectangle. Corners default to 6pt; pass radius 0 for a square box. */
  const rect = (o: { x: number; y: number; width: number; height: number; color?: Rgb; borderColor?: Rgb; borderWidth?: number; radius?: number }) => {
    const r = Math.min(o.radius ?? 6, o.width / 2, o.height / 2);
    if (r <= 0) {
      page.drawRectangle(o);
      return;
    }
    const { x, y, width: w, height: h } = o;
    const k = r * 0.5523;
    page.pushOperators(
      moveTo(x + r, y),
      lineTo(x + w - r, y),
      appendBezierCurve(x + w - r + k, y, x + w, y + r - k, x + w, y + r),
      lineTo(x + w, y + h - r),
      appendBezierCurve(x + w, y + h - r + k, x + w - r + k, y + h, x + w - r, y + h),
      lineTo(x + r, y + h),
      appendBezierCurve(x + r - k, y + h, x, y + h - r + k, x, y + h - r),
      lineTo(x, y + r),
      appendBezierCurve(x, y + r - k, x + r - k, y, x + r, y),
      closePath(),
    );
    if (o.color) page.pushOperators(setFillingRgbColor(o.color.red, o.color.green, o.color.blue));
    if (o.borderColor) {
      page.pushOperators(setStrokingRgbColor(o.borderColor.red, o.borderColor.green, o.borderColor.blue), setLineWidth(o.borderWidth ?? 1));
    }
    page.pushOperators(o.color && o.borderColor ? fillAndStroke() : o.color ? fill() : stroke());
  };
  /** Draws a rounded (pill-shaped) segment: a rectangle with round caps at both ends. */
  const pillSegment = (x: number, baseline: number, w: number, h: number, color: Rgb) => {
    const r = Math.min(h, w) / 2;
    page.drawRectangle({ x: x + r, y: baseline, width: Math.max(0, w - 2 * r), height: h, color });
    page.drawCircle({ x: x + r, y: baseline + h / 2, size: r, color });
    page.drawCircle({ x: x + w - r, y: baseline + h / 2, size: r, color });
  };
  /** Progress bar: a grey track with a coloured fill, both with rounded ends. */
  const bar = (x: number, baseline: number, w: number, pct: number, color: Rgb, h = 6) => {
    pillSegment(x, baseline, w, h, C.line);
    const filled = (Math.max(0, Math.min(100, pct)) / 100) * w;
    if (filled > 0) pillSegment(x, baseline, filled, h, color);
  };
  /** Circular progress: a grey ring with a coloured arc. Starts at 12 o'clock and runs clockwise. */
  const ring = (cx: number, cy: number, radius: number, pct: number, color: Rgb, thick: number) => {
    page.drawCircle({ x: cx, y: cy, size: radius, borderColor: C.line, borderWidth: thick });
    const p = Math.max(0, Math.min(100, pct));
    if (p <= 0) return;
    const steps = Math.max(2, Math.ceil(120 * (p / 100)));
    const sweep = (p / 100) * 2 * Math.PI;
    const start = Math.PI / 2;
    let prev = { x: cx + radius * Math.cos(start), y: cy + radius * Math.sin(start) };
    for (let i = 1; i <= steps; i++) {
      const a = start - (sweep * i) / steps;
      const pt = { x: cx + radius * Math.cos(a), y: cy + radius * Math.sin(a) };
      page.drawLine({ start: prev, end: pt, thickness: thick, color, lineCap: LineCapStyle.Round });
      prev = pt;
    }
  };
  const pill = (status: Status, x: number, baseline: number) => {
    const s = STATUS[status];
    const w = 56;
    rect({ x, y: baseline - 2.5, width: w, height: 10.5, color: s.bg, radius: 3 });
    const size = 6.2;
    text(s.word, x + (w - bold.widthOfTextAtSize(s.word, size)) / 2, baseline, size, bold, s.dark);
  };
  const rule = (yy: number) => page.drawLine({ start: { x: M, y: yy }, end: { x: PAGE_W - M, y: yy }, thickness: 0.5, color: C.line });

  const sections = buildSections(r);
  const all = sections.flatMap((s) => s.checks);
  const measured = all.filter((c) => c.status !== "na");
  const passed = measured.filter((c) => c.status === "pass").length;
  const toFix = measured.filter((c) => c.status !== "pass").length;
  const notChecked = all.length - measured.length;
  const crawlersAllowed = r.crawlers.filter((c) => c.status === "allowed").length;
  const pctOf = (n: number, d: number) => (d === 0 ? 100 : Math.round((n / d) * 100));
  // Overall score: prompt visibility, competitors, AEO, GEO and SEO, averaged (see overallScore).
  const composite = overallScore(r, all);
  const overall = composite.overall;
  const scoreColor = overall >= 81 ? C.green : overall >= 51 ? C.amber : C.red;
  const scoreWord = overall >= 81 ? "Good" : overall >= 51 ? "Fair" : "Low";

  // ---- Page 1: cover band, score, plain-language summary, areas, KPIs, score by area ----
  newPage();
  page.drawRectangle({ x: 0, y: PAGE_H - 100, width: PAGE_W, height: 100, color: C.brand });
  if (logoImage) page.drawImage(logoImage, { x: M, y: PAGE_H - 62, width: 36, height: 36 });
  const wordX = M + (logoImage ? 46 : 0);
  // Wordmark baselines sit on the logo's vertical centre (logo spans PAGE_H-62 to PAGE_H-26).
  text("Agentic", wordX, PAGE_H - 49.5, 16, bold, C.white);
  text("SEO", wordX + bold.widthOfTextAtSize("Agentic", 16), PAGE_H - 49.5, 16, bold, C.mint);
  textRight("AI Visibility Report", PAGE_W - M, PAGE_H - 52.5, 24, bold, C.white);
  const mm = String(generatedAt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(generatedAt.getUTCDate()).padStart(2, "0");
  textRight(`${host}   |   Generated ${mm}-${dd}-${generatedAt.getUTCFullYear()}`, PAGE_W - M, PAGE_H - 72, 10, font, C.mint);

  // Readiness score and the plain-language summary
  const rowTop = PAGE_H - 100 - 22;
  const scoreH = 178;
  const scoreBottom = rowTop - scoreH;
  rect({ x: M, y: scoreBottom, width: 190, height: scoreH, color: C.white, borderColor: C.line, borderWidth: 1 });
  text("OVERALL SCORE", M + 14, rowTop - 18, 7.5, bold, C.muted);
  const rcx = M + 95;
  const rcy = scoreBottom + 86;
  ring(rcx, rcy, 54, overall, scoreColor, 10);
  textCenter(String(overall), rcx, rcy - 4, 28, bold, C.ink);
  textCenter("out of 100", rcx, rcy - 18, 7.5, font, C.muted);
  textCenter(scoreWord, rcx, scoreBottom + 14, 11, bold, scoreColor);

  const panelX = M + 202;
  const panelW = PAGE_W - M - panelX;
  rect({ x: panelX, y: scoreBottom, width: panelW, height: scoreH, color: C.tint });
  text("What this means", panelX + 14, rowTop - 18, 11, bold, C.brand);
  let py = rowTop - 36;
  for (const sentence of plainSummary(r, sections, overall)) {
    for (const line of wrap(sentence, font, 8.4, panelW - 28)) {
      text(line, panelX + 14, py, 8.4, font, C.ink);
      py -= 11.2;
    }
    py -= 3;
  }
  py -= 2;
  text("By category", panelX + 14, py, 7.5, bold, C.muted);
  py -= 14;
  const pvPart = composite.parts.find((part) => part.label === "Prompt visibility");
  // Always shown, first in the list. It reads 0% when the prompt test did not run.
  text("Prompt visibility", panelX + 14, py, 8, bold, C.ink);
  bar(panelX + 112, py - 1, panelW - 178, pvPart ? pvPart.value : 0, colorFor(pvPart ? pvPart.value : 0), 6);
  textRight(`${pvPart ? pvPart.value : 0}%`, PAGE_W - M - 14, py, 8, bold, C.ink);
  py -= 15;
  for (const cat of Object.keys(CATEGORY_HELP) as Category[]) {
    const ms = all.filter((c) => c.category === cat && c.status !== "na");
    const p = pctOf(ms.filter((c) => c.status === "pass").length, ms.length);
    text(cat, panelX + 14, py, 8, bold, C.ink);
    bar(panelX + 112, py - 1, panelW - 178, ms.length ? p : 0, colorFor(p), 6);
    textRight(ms.length ? `${p}%` : "n/a", PAGE_W - M - 14, py, 8, bold, C.ink);
    py -= 15;
  }

  // Key performance areas: one card per category
  y = scoreBottom - 16;
  text("Key performance areas", M, y - 11, 11, bold, C.brand);
  y -= 22;
  const cardW = (CONTENT_W - 30) / 4;
  const cardH = 108;
  (Object.keys(CATEGORY_HELP) as Category[]).forEach((cat, i) => {
    const x = M + i * (cardW + 10);
    const top = y;
    const ms = all.filter((c) => c.category === cat && c.status !== "na");
    const pass = ms.filter((c) => c.status === "pass").length;
    const p = pctOf(pass, ms.length);
    rect({ x, y: top - cardH, width: cardW, height: cardH, color: C.white, borderColor: C.line, borderWidth: 1 });
    text(cat, x + 10, top - 18, 9.5, bold, C.brand);
    ring(x + cardW - 26, top - 42, 13, ms.length ? p : 0, colorFor(p), 4);
    textCenter(ms.length ? `${p}%` : "n/a", x + cardW - 26, top - 44, 6.6, bold, C.ink);
    text(`${pass} of ${ms.length} passed`, x + 10, top - 36, 7.2, bold, C.ink);
    wrap(CATEGORY_HELP[cat], font, 6.6, cardW - 20).forEach((line, li) => text(line, x + 10, top - 70 - li * 8.6, 6.6, font, C.muted));
  });
  y -= cardH + 14;

  // KPI tiles
  const kpiH = 66;
  const kpiW = (CONTENT_W - 30) / 4;
  const kpis: { label: string; value: string; sub: string; ring?: number; bar?: number }[] = [
    { label: "Crawlers allowed", value: `${crawlersAllowed} of ${r.crawlers.length}`, sub: "AI search bots", bar: pctOf(crawlersAllowed, r.crawlers.length) },
    { label: "Checks passed", value: `${passed} of ${measured.length}`, sub: "measured checks", ring: pctOf(passed, measured.length) },
    { label: "To fix", value: String(toFix), sub: "warnings and failures" },
    { label: "Not checked yet", value: String(notChecked), sub: "need live or off-site tests" },
  ];
  kpis.forEach((k, i) => {
    const x = M + i * (kpiW + 10);
    rect({ x, y: y - kpiH, width: kpiW, height: kpiH, color: C.white, borderColor: C.line, borderWidth: 1 });
    text(k.label.toUpperCase(), x + 10, y - 16, 6.8, bold, C.muted);
    text(k.value, x + 10, y - 38, 16, bold, C.ink);
    text(k.sub, x + 10, y - 46, 6.8, font, C.muted);
    if (k.bar !== undefined) bar(x + 10, y - kpiH + 7, kpiW - 20, k.bar, colorFor(k.bar), 5);
    if (k.ring !== undefined) {
      ring(x + kpiW - 22, y - 36, 12, k.ring, colorFor(k.ring), 3.5);
      textCenter(`${Math.round(k.ring)}%`, x + kpiW - 22, y - 38, 6.4, bold, C.ink);
    }
  });
  y -= kpiH + 20;

  // Score by area: one row per section
  text("Score by area", M, y - 11, 11, bold, C.brand);
  y -= 24;
  const nameW = 224;
  text("Area", M, y, 7, bold, C.muted);
  text("Score", M + nameW + 8, y, 7, bold, C.muted);
  ["Pass", "Warn", "Fail", "N/C"].forEach((h, i) => text(h, M + 392 + i * 36, y, 7, bold, C.muted));
  y -= 8;
  rule(y);
  y -= 12;
  for (const s of sections) {
    ensure(16);
    const m = s.checks.filter((c) => c.status !== "na");
    const p = m.length ? pctOf(m.filter((c) => c.status === "pass").length, m.length) : 0;
    const count = (st: Status) => s.checks.filter((c) => c.status === st).length;
    text(fit(s.title, font, 8, nameW - 6), M, y, 8, font, C.ink);
    bar(M + nameW + 8, y - 1, 130, m.length ? p : 0, colorFor(p), 6);
    text(m.length ? `${p}%` : "n/a", M + nameW + 144, y, 8, bold, C.ink);
    (["pass", "warn", "fail", "na"] as Status[]).forEach((st, i) => text(String(count(st)), M + 392 + i * 36, y, 8, font, C.ink));
    y -= 16;
  }

  // ---- Prompt visibility: the buyer questions, and whether the site is named in each AI answer ----
  const pv = r.promptVisibility;
  if (pv) {
    newPage();
    text("Prompt visibility", M, y - 16, 16, bold, C.brand);
    y -= 26;
    if (pv.status === "skipped") {
      paragraph(pv.reason, 8.2, C.muted);
      y -= 14;
    } else {
      const ran = pv.checks.filter((c) => !c.failed);
      const namedCount = ran.filter((c) => c.named).length;
      paragraph(
        `We asked ${pv.engine} ${pv.checks.length} buyer prompts with web search on, the way a customer would. None of the prompts names ${pv.brand}. ${pv.brand} is named in ${namedCount} of ${ran.length} answers.`,
        8.2,
        C.muted,
      );
      y -= 10;
      const Q_X = M + 8;
      const Q_W = 300;
      const TYPE_X = M + 322;
      const CITED_X = M + 412;
      const TAG_X = PAGE_W - M - 56;
      const QSIZE = 7.6;
      const drawPromptHeader = () => {
        rect({ x: M, y: y - 11, width: CONTENT_W, height: 11, color: C.head, radius: 3 });
        text("PROMPT", Q_X, y - 7, 6.4, bold, C.muted);
        text("TYPE", TYPE_X, y - 7, 6.4, bold, C.muted);
        text("CITED", CITED_X, y - 7, 6.4, bold, C.muted);
        text("NAMED", TAG_X + (56 - bold.widthOfTextAtSize("NAMED", 6.4)) / 2, y - 7, 6.4, bold, C.muted);
        y -= 11;
        rule(y);
        y -= 3;
      };
      repeatHeader = drawPromptHeader;
      drawPromptHeader();
      pv.checks.forEach((c, i) => {
        const lines = wrap(c.prompt, font, QSIZE, Q_W);
        const rowH = Math.max(lines.length * QSIZE * 1.32, 12) + 8;
        ensure(rowH);
        if (i % 2 === 0) rect({ x: M, y: y - rowH, width: CONTENT_W, height: rowH, color: C.zebra, radius: 0 });
        const base = y - QSIZE - 3;
        lines.forEach((l, li) => text(l, Q_X, base - li * QSIZE * 1.32, QSIZE, font, C.ink));
        text(c.type.charAt(0).toUpperCase() + c.type.slice(1), TYPE_X, base, 7.2, bold, C.brandMid);
        text(c.failed ? "-" : c.cited ? "Yes" : "No", CITED_X, base, 7.4, font, C.ink);
        const tag = c.failed
          ? { word: "NOT RUN", bg: STATUS.na.bg, dark: STATUS.na.dark }
          : c.named
            ? { word: "YES", bg: STATUS.pass.bg, dark: STATUS.pass.dark }
            : { word: "NO", bg: STATUS.fail.bg, dark: STATUS.fail.dark };
        rect({ x: TAG_X, y: base - 2.5, width: 56, height: 10.5, color: tag.bg, radius: 3 });
        text(tag.word, TAG_X + (56 - bold.widthOfTextAtSize(tag.word, 6.2)) / 2, base, 6.2, bold, tag.dark);
        y -= rowH;
        rule(y);
      });
      repeatHeader = null;
      y -= 14;

      // Share table: how many of the answers name each brand, the site first, then its competitors.
      const total = pv.checks.filter((c) => !c.failed).length;
      if (pv.share.length > 0 && total > 0) {
        const shareLabel = `% of AI answers that name each brand (${total} answers)`;
        ensure(40);
        text(shareLabel, M, y - 9, 8, bold, C.ink);
        y -= 16;
        pv.share.forEach((s) => {
          ensure(18);
          const pct = Math.round((s.count / total) * 100);
          text(s.you ? `${s.name} (you)` : s.name, M + 8, y - 8, 7.8, s.you ? bold : font, s.you ? C.brandMid : C.ink);
          textRight(`${s.count} answers · ${pct}%`, PAGE_W - M - 8, y - 8, 7.4, font, C.muted);
          rect({ x: M + 8, y: y - 15, width: CONTENT_W - 16, height: 4, color: C.head, radius: 2 });
          if (pct > 0) rect({ x: M + 8, y: y - 15, width: Math.max(4, ((CONTENT_W - 16) * pct) / 100), height: 4, color: s.you ? C.brand : C.muted, radius: 2 });
          y -= 18;
        });
        y -= 8;
      }
    }
  }

  // ---- Detailed results: every check, grouped by area. Each area stays together on one page where it fits. ----
  // Starts straight after the prompt section, on the same page if there is room.
  ensure(120);
  text("Detailed results", M, y - 16, 16, bold, C.brand);
  y -= 26;
  paragraph("Every check, grouped by area. Each warning or failure has a fix line under it. NOT CHECKED means the free checker needs a live AI answer test or an off-site search to measure it.", 8.2, C.muted);
  y -= 10;

  // Columns: CHECK on the left, FINDING in the middle, STATUS on the right edge.
  const CHECK_X = M + 8;
  const CHECK_W = 200;
  const FINDING_X = M + 216;
  const STATUS_X = PAGE_W - M - 56;
  const FINDING_W = STATUS_X - 12 - FINDING_X;
  const SIZE = 7.6;
  const LH = SIZE * 1.32;
  const FIX_SIZE = 7.2;
  const FIX_LH = FIX_SIZE * 1.32;

  /** Measures one check row before drawing, so a whole area can be kept on one page. */
  const measureRow = (c: VisibilityCheck) => {
    const labelLines = wrap(c.label, bold, SIZE, CHECK_W);
    const detailLines = wrap(c.detail || " ", font, SIZE, FINDING_W);
    const fixLines = (c.status === "fail" || c.status === "warn") && c.fix ? wrap(`Fix: ${c.fix}`, italic, FIX_SIZE, CONTENT_W - 16) : [];
    const bodyH = Math.max(labelLines.length, detailLines.length, 1) * LH + 9;
    const fixH = fixLines.length ? fixLines.length * FIX_LH + 3 : 0;
    return { labelLines, detailLines, fixLines, bodyH, rowH: bodyH + fixH + 2 };
  };

  const drawChecksHeader = () => {
    rect({ x: M, y: y - 11, width: CONTENT_W, height: 11, color: C.head, radius: 3 });
    text("CHECK", CHECK_X, y - 7, 6.4, bold, C.muted);
    text("FINDING", FINDING_X, y - 7, 6.4, bold, C.muted);
    text("STATUS", STATUS_X + (56 - bold.widthOfTextAtSize("STATUS", 6.4)) / 2, y - 7, 6.4, bold, C.muted);
    y -= 11;
    rule(y);
    y -= 3;
  };

  for (const s of sections) {
    const m = s.checks.filter((c) => c.status !== "na");
    const count = (st: Status) => s.checks.filter((c) => c.status === st).length;
    const p = m.length ? pctOf(m.filter((c) => c.status === "pass").length, m.length) : 0;
    const rows = s.checks.map(measureRow);
    // An area may start here only if its title and first row fit; after that it continues on the next page.
    ensure(52 + 14 + rows[0].rowH);

    rect({ x: M, y: y - 52, width: CONTENT_W, height: 52, color: C.tint });
    text(fit(s.title, bold, 10, CONTENT_W - 90), M + 10, y - 17, 10, bold, C.brand);
    textRight(m.length ? `${p}%` : "n/a", PAGE_W - M - 10, y - 17, 10, bold, m.length ? colorFor(p) : C.muted);
    text(`${count("pass")} pass   ${count("warn")} warn   ${count("fail")} fail   ${count("na")} not checked`, M + 10, y - 33, 6.8, bold, C.ink);
    text(fit(s.help, font, 7.2, CONTENT_W - 20), M + 10, y - 45, 7.2, font, C.muted);
    y -= 52;
    repeatHeader = () => {
      text(`${s.title} (continued)`, M, y - 9, 8, bold, C.brand);
      y -= 14;
      drawChecksHeader();
    };
    drawChecksHeader();

    s.checks.forEach((c, i) => {
      const row = rows[i];
      ensure(row.rowH);
      if (i % 2 === 0) rect({ x: M, y: y - row.rowH, width: CONTENT_W, height: row.rowH, color: C.zebra, radius: 0 });
      const base = y - SIZE - 3;
      pill(c.status, STATUS_X, base);
      row.labelLines.forEach((l, li) => text(l, CHECK_X, base - li * LH, SIZE, bold, C.ink));
      row.detailLines.forEach((l, li) => text(l, FINDING_X, base - li * LH, SIZE, font, C.muted));
      row.fixLines.forEach((l, li) => text(l, CHECK_X, y - row.bodyH - FIX_SIZE - li * FIX_LH, FIX_SIZE, italic, C.brandMid));
      // Column dividers, so the rows read as a table.
      [FINDING_X - 10, STATUS_X - 8].forEach((vx) => page.drawLine({ start: { x: vx, y }, end: { x: vx, y: y - row.bodyH }, thickness: 0.4, color: C.line }));
      y -= row.rowH;
      rule(y);
    });
    repeatHeader = null;
    y -= 14;
  }

  // ---- Action plan: starts on a new page after the report ----
  newPage();
  text("Action plan", M, y - 16, 16, bold, C.brand);
  y -= 26;
  paragraph("Work through one month at a time. Each task links back to a check in the detailed results. Tick the box when a task is done, then run the free checker again to see your score move.", 8.2, C.muted);
  y -= 10;

  const drawPlanHeader = () => {
    rect({ x: M, y: y - 11, width: CONTENT_W, height: 11, color: C.head, radius: 3 });
    text("TASK", M + 22, y - 7, 6.4, bold, C.muted);
    text("AREA", M + 284, y - 7, 6.4, bold, C.muted);
    text("WHY IT MATTERS", M + 350, y - 7, 6.4, bold, C.muted);
    y -= 11;
    rule(y);
    y -= 3;
  };
  const plan = buildActionPlan(sections);
  for (const month of [1, 2, 3] as const) {
    const items = plan.filter((p) => p.month === month);
    ensure(22 + 60);
    rect({ x: M, y: y - 22, width: CONTENT_W, height: 22, color: C.brand });
    text(MONTH_TITLE[month], M + 10, y - 15, 9.5, bold, C.white);
    const countLabel = `${items.length} task${items.length === 1 ? "" : "s"}`;
    textRight(countLabel, PAGE_W - M - 10, y - 15, 8, font, C.mint);
    y -= 30;
    for (const line of wrap(MONTH_GOALS[month], font, 8, CONTENT_W)) {
      ensure(11);
      text(line, M, y - 8, 8, font, C.muted);
      y -= 10.6;
    }
    y -= 6;
    if (items.length === 0) {
      paragraph("Nothing to fix this month.", 8, C.muted);
      y -= 10;
      continue;
    }
    repeatHeader = drawPlanHeader;
    drawPlanHeader();
    items.forEach((item, i) => {
      const tSize = 8;
      const wSize = 7.2;
      const tLines = wrap(item.action, font, tSize, 250);
      const wLines = wrap(item.why, font, wSize, CONTENT_W - 350);
      const rowH = Math.max(tLines.length * tSize * 1.32, wLines.length * wSize * 1.32) + 8;
      ensure(rowH);
      if (i % 2 === 0) rect({ x: M, y: y - rowH, width: CONTENT_W, height: rowH, color: C.zebra, radius: 0 });
      const base = y - tSize - 3;
      rect({ x: M + 6, y: base - 1, width: 8, height: 8, borderColor: C.brand, borderWidth: 0.8, color: C.white, radius: 2 });
      tLines.forEach((l, li) => text(l, M + 22, base - li * tSize * 1.32, tSize, font, C.ink));
      const chipW = bold.widthOfTextAtSize(clean(item.category), 6.4) + 10;
      rect({ x: M + 284, y: base - 2.5, width: chipW, height: 10, color: C.white, borderColor: C.line, borderWidth: 0.6, radius: 3 });
      text(item.category, M + 289, base, 6.4, bold, C.brandMid);
      wLines.forEach((l, li) => text(l, M + 350, y - 7.2 - 3 - li * 7.2 * 1.32, 7.2, font, C.muted));
      [M + 278, M + 342].forEach((vx) => page.drawLine({ start: { x: vx, y }, end: { x: vx, y: y - rowH }, thickness: 0.4, color: C.line }));
      y -= rowH;
      rule(y);
    });
    repeatHeader = null;
    y -= 26;
  }

  // Closing call to action with a link to the product.
  y -= 12;
  ensure(104);
  const ctaH = 92;
  const ctaY = y - ctaH;
  rect({ x: M, y: ctaY, width: CONTENT_W, height: ctaH, color: C.tint, borderColor: C.line, borderWidth: 0.8, radius: 6 });
  textCenter("Ready to improve your AI visibility?", PAGE_W / 2, y - 26, 12, bold, C.brand);
  const ctaCopy = "This report was generated by AgenticSEO. Follow the action plan to close gaps, strengthen your brand framing, and increase your presence across AI-powered search engines.";
  const ctaLines = wrap(ctaCopy, font, 8.4, CONTENT_W - 60);
  ctaLines.forEach((l, li) => textCenter(l, PAGE_W / 2, y - 44 - li * 11.2, 8.4, font, C.ink));
  const ctaUrl = "www.agenticseo.tools";
  const ctaUrlY = y - 44 - ctaLines.length * 11.2 - 2;
  const ctaUrlW = font.widthOfTextAtSize(ctaUrl, 8.4);
  textCenter(ctaUrl, PAGE_W / 2, ctaUrlY, 8.4, bold, C.brand);
  const ctaLink = doc.context.register(
    doc.context.obj({
      Type: PDFName.of("Annot"),
      Subtype: PDFName.of("Link"),
      Rect: [PAGE_W / 2 - ctaUrlW / 2, ctaUrlY - 2, PAGE_W / 2 + ctaUrlW / 2, ctaUrlY + 9],
      Border: [0, 0, 0],
      A: { Type: PDFName.of("Action"), S: PDFName.of("URI"), URI: PDFString.of("https://www.agenticseo.tools/") },
    }),
  );
  page.node.addAnnot(ctaLink);
  y = ctaY - 10;

  // Footer on every page
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: M - 6 }, end: { x: PAGE_W - M, y: M - 6 }, thickness: 0.5, color: C.line });
    const copy = "Copyright © 2026 Andolasoft Inc.";
    p.drawText(clean(copy), { x: M, y: M - 16, size: 7, font, color: C.muted });
    const copyW = font.widthOfTextAtSize(clean(copy), 7);
    // Clickable link over the copyright text.
    const linkRef = doc.context.register(
      doc.context.obj({
        Type: PDFName.of("Annot"),
        Subtype: PDFName.of("Link"),
        Rect: [M, M - 18, M + copyW, M - 6],
        Border: [0, 0, 0],
        A: { Type: PDFName.of("Action"), S: PDFName.of("URI"), URI: PDFString.of("https://www.andolasoft.com/") },
      }),
    );
    p.node.addAnnot(linkRef);
    const sep = "  |  ";
    const brand = "AgenticSEO";
    const sepX = M + copyW;
    const brandX = sepX + font.widthOfTextAtSize(sep, 7);
    const brandW = bold.widthOfTextAtSize(brand, 7);
    p.drawText(sep, { x: sepX, y: M - 16, size: 7, font, color: C.muted });
    p.drawText(brand, { x: brandX, y: M - 16, size: 7, font, color: C.muted });
    const brandLink = doc.context.register(
      doc.context.obj({
        Type: PDFName.of("Annot"),
        Subtype: PDFName.of("Link"),
        Rect: [brandX, M - 18, brandX + brandW, M - 6],
        Border: [0, 0, 0],
        A: { Type: PDFName.of("Action"), S: PDFName.of("URI"), URI: PDFString.of("https://www.agenticseo.tools/") },
      }),
    );
    p.node.addAnnot(brandLink);
    p.drawText(clean(`${sep.trimEnd()}  AI Visibility Report  |  ${host}`), { x: brandX + brandW, y: M - 16, size: 7, font, color: C.muted });
    const label = `Page ${i + 1} of ${pages.length}`;
    p.drawText(label, { x: PAGE_W - M - font.widthOfTextAtSize(label, 7), y: M - 16, size: 7, font, color: C.muted });
  });

  return { bytes: await doc.save(), pages: pages.length };
}

/**
 * Builds the PDF. The page count follows the results: the detailed checks run on as many pages as they need,
 * then the three-month action plan starts on a new page. Pass the logo PNG bytes to brand the cover.
 * Loads the PDF library only when called.
 */
export async function buildReportPdf(r: VisibilitySignals, generatedAt: Date, logo?: Uint8Array): Promise<Blob> {
  const { bytes } = await renderReport(r, generatedAt, logo);
  return new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
}
