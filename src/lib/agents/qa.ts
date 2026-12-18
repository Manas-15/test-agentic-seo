import "server-only";
import { z } from "zod";
import { and, desc, eq, ne } from "drizzle-orm";
import { schema } from "@/db";
import type { Article, QaReport, Ticket } from "@/db/schema";
import type { QaCheck } from "@/db/schema";
import { externalLinkAllowlist, links, runChecks, type CheckRules } from "@/lib/qa/checks";
import { parseCompetitors } from "@/lib/integrations/ai-assistants";
import { autoFixDraft } from "@/lib/qa/autofix";
import { exactTitleIn, extraApprovedText, docUrls, screenshotFailedIn, isHowTo, isPageUrl, keepsTitleFor, titleFactErrorSaid, libraryImages, livePages, overlappingPages, targetPageTraffic, ticketNeedsImage } from "./content-context";
import { screenshotsAvailable } from "@/lib/integrations/screenshots";
import { qaSystemFor } from "./prompts";
import { recordQaLessons } from "./qa-lessons";
import { businessBrief, ctaUrls, splitList, type AgentContext } from "./context";
import { COVER_SOURCE, ensureBlogCover } from "@/lib/blog-cover-store";

const AREAS = ["intent", "structure", "voice", "seo", "accuracy", "sources", "assets", "readiness"] as const;

const ReviewSchema = z.object({
  areaScores: z.object(Object.fromEntries(AREAS.map((a) => [a, z.number().min(0).max(5)])) as Record<(typeof AREAS)[number], z.ZodNumber>),
  criticalFails: z.array(z.string()).default([]),
  requiredFixes: z.array(z.string()).default([]),
  optionalImprovements: z.array(z.string()).default([]),
  manualFollowUps: z.array(z.string()).default([]),
  summary: z.string().default(""),
});

/** Opens each internal link (up to 25). Broken links are a critical fail the writer can fix. */
async function checkInternalLinks(siteUrl: string, md: string): Promise<QaCheck> {
  const site = new URL(siteUrl);
  const host = site.hostname.replace(/^www\./, "");
  const urls = new Set<string>();
  for (const l of links(md)) {
    try {
      const u = new URL(l.href, site);
      if (u.hostname.replace(/^www\./, "") === host && /^https?:$/.test(u.protocol)) urls.add(u.href.split("#")[0]);
    } catch {
      /* not a URL */
    }
  }
  const list = [...urls].slice(0, 25);
  const broken: string[] = [];
  await Promise.all(
    list.map(async (u) => {
      // A slow page is not a broken page: HEAD first, then a real GET with a longer limit, and a second try before giving up.
      const open = async (method: "HEAD" | "GET", ms: number) => (await fetch(u, { method, redirect: "follow", signal: AbortSignal.timeout(ms) })).status;
      try {
        let status: number;
        try {
          status = await open("HEAD", 10_000);
          if (status === 405 || status === 403 || status >= 500) status = await open("GET", 25_000);
        } catch {
          status = await open("GET", 25_000);
        }
        if (status >= 400) broken.push(`${u} (${status})`);
      } catch {
        broken.push(`${u} (no answer)`);
      }
    }),
  );
  return {
    id: "links_work",
    label: "Internal links work",
    passed: broken.length === 0,
    critical: true,
    detail: broken.length
      ? `Broken: ${broken.join(", ")}. Use only URLs from the list of real pages.`
      : `${list.length} internal link(s) checked. All load.`,
  };
}

/** The code-check rules for one ticket. Shared by the QA gate and by the writer's own check before it saves a draft. */
export async function buildCheckRules(ctx: AgentContext, ticket: Ticket): Promise<{ rules: CheckRules; isRefresh: boolean; protectTitle: boolean }> {
  const { config } = ctx;
  const isRefresh = ["refresh", "snippet", "internal_links"].includes(ticket.type);
  const library = await libraryImages(ctx);
  const needsCover = await ticketNeedsImage(ticket);
  // A title the brief, or an earlier QA report of this ticket, gives word for word is locked: the keyword and length rules do not apply to it,
  // and the automatic shortening leaves it alone. Otherwise those rules and the lock fight, and every version fails on the same title.
  const [lastReport] = await ctx.db.select({ fixes: schema.qaReports.requiredFixes, fails: schema.qaReports.criticalFails, summary: schema.qaReports.summary }).from(schema.qaReports).where(eq(schema.qaReports.ticketId, ticket.id)).orderBy(desc(schema.qaReports.createdAt)).limit(1);
  const lockedTitle = exactTitleIn([ticket.brief, ...(lastReport ? [...lastReport.fixes, ...lastReport.fails] : [])], { brand: ctx.site.name });
  const titleFactError = !!lastReport && titleFactErrorSaid([...lastReport.fixes, ...lastReport.fails, lastReport.summary]);
  const protectTitle = keepsTitleFor(ticket, isRefresh, await targetPageTraffic(ctx, ticket), titleFactError) || !!lockedTitle;
  const rules: CheckRules = {
    maxReadingGrade: config.qa.maxReadingGrade,
    banEmDash: config.qa.banEmDash,
    bannedPhrases: splitList(config.business.bannedPhrases),
    minWords: config.qa.minWords,
    // Every ticket has a cover (the page's own or a generated one), and the cover counts as the first image.
    minImages: config.qa.minImages,
    imagesCritical: screenshotsAvailable(ctx.config, ctx.secrets),
    ctaUrls: ctaUrls(config),
    siteUrl: ctx.site.siteUrl,
    // The brief and the figures the last QA report quoted count as approved, so the numbers check never removes what a required fix asks for.
    approvedFacts: config.business.productFacts?.trim() ? [config.business.productFacts, extraApprovedText(ticket.brief, lastReport?.fixes ?? [])].join("\n") : config.business.productFacts,
    docUrls: docUrls(ctx),
    // A refresh of a product page (pricing, home...) keeps its own design, so no product screenshot is required.
    libraryAssetIds: needsCover ? library.map((l) => l.id) : [],
    allowedExternalHosts: externalLinkAllowlist(ticket.brief, [...parseCompetitors(config.business.competitors).filter((c) => c.domain).map((c) => `https://${c.domain}`), ...docUrls(ctx), ...ctaUrls(config)]),
    productName: ctx.site.name,
  };
  return { rules, isRefresh, protectTitle };
}

/**
 * The "Images, CTA, schema" area is measured by code: images, alt text, the call to action and the product image are code checks,
 * and code builds the schema. When all of those pass, the area is at least 4 of 5.
 */
export function floorAssetsScore<T extends Record<string, number>>(areaScores: T, checks: { id: string; passed: boolean }[]): T {
  const own = checks.filter((c) => ["cover", "images", "image_alt", "cta", "product_image"].includes(c.id));
  if (own.some((c) => !c.passed) || areaScores.assets >= 4) return areaScores;
  return { ...areaScores, assets: 4 };
}

/** Step 4: the QA gate. Code checks + an AI editor review. Saves and returns the report. */
export async function runQa(ctx: AgentContext, ticket: Ticket, article: Article): Promise<QaReport> {
  const { config } = ctx;
  const { rules, isRefresh, protectTitle } = await buildCheckRules(ctx, ticket);
  // Mechanical fixes first (dashes, www host, extra H1). The fixed text is saved to the draft, so the reviewer sees what the checks saw.
  const fixed = autoFixDraft(
    {
      title: article.title,
      metaTitle: article.metaTitle,
      metaDescription: article.metaDescription,
      bodyMarkdown: article.bodyMarkdown,
      keyword: ticket.keyword,
      isRefresh,
      isPage: isPageUrl(ticket.targetUrl),
      isHowTo: isHowTo(ticket),
      protectTitle,
    },
    rules,
  );
  const titleBeforeFix = article.title;
  let autoFixNote = "";
  if (fixed.applied.length) {
    const changed = {
      title: fixed.input.title,
      metaTitle: fixed.input.metaTitle,
      metaDescription: fixed.input.metaDescription,
      bodyMarkdown: fixed.input.bodyMarkdown,
    };
    await ctx.db.update(schema.articles).set(changed).where(eq(schema.articles.id, article.id));
    Object.assign(article, changed);
    // The automatic cover shows the title, so it follows the title the draft ends up with. A cover a person picked stays.
    if (changed.title !== titleBeforeFix && article.images[0]?.sourceUrl === COVER_SOURCE) {
      const cover = await ensureBlogCover(ctx.site.id, ctx.site.name, ctx.site.siteUrl, changed.title);
      const images = [cover, ...article.images.slice(1).filter((i) => i.assetId !== cover.assetId)];
      await ctx.db.update(schema.articles).set({ images }).where(eq(schema.articles.id, article.id));
      article.images = images;
    }
    autoFixNote = `Automatic fixes applied to this draft: ${fixed.applied.map((a) => a.what).join("; ")}.`;
    ctx.log(autoFixNote);
  }
  const det = runChecks(
    {
      title: article.title,
      metaTitle: article.metaTitle,
      metaDescription: article.metaDescription,
      bodyMarkdown: article.bodyMarkdown,
      keyword: ticket.keyword,
      isRefresh,
      isPage: isPageUrl(ticket.targetUrl),
      isHowTo: isHowTo(ticket),
      protectTitle,
      coverImages: article.images.filter((i) => i.assetId).slice(0, 1).map((i) => ({ alt: i.alt, assetId: i.assetId, chosen: i.sourceUrl === "library" })),
    },
    rules,
  );
  // A new page must not target the same keyword as a page that already exists.
  if (ticket.type === "new_content") {
    const overlap = await overlappingPages(ctx, ticket);
    det.checks.push({
      id: "no_overlap",
      label: "No overlap with existing pages",
      passed: overlap.length === 0,
      critical: true,
      detail: overlap.length
        ? `These pages already target "${ticket.keyword}": ${overlap.map((o) => o.url).join(", ")}. Give this article a clearly different angle and link to them, or turn the ticket into a refresh of the best one.`
        : "No existing page targets the same keyword.",
    });
  }
  det.checks.push(await checkInternalLinks(ctx.site.siteUrl, article.bodyMarkdown));
  ctx.log(`Code checks: ${det.checks.filter((c) => !c.passed).length} failed, reading grade ${det.readingGrade}, ${det.wordCount} words`);

  const live = await livePages(ctx);
  // What this reviewer asked in the round before. A new reviewer run has no memory, so without this it invents new demands every round and the draft never settles.
  const [prevReport] = await ctx.db
    .select({ fixes: schema.qaReports.requiredFixes, fails: schema.qaReports.criticalFails })
    .from(schema.qaReports)
    .where(and(eq(schema.qaReports.ticketId, ticket.id), ne(schema.qaReports.articleId, article.id)))
    .orderBy(desc(schema.qaReports.createdAt))
    .limit(1);
  const lastAsked = prevReport ? [...prevReport.fails, ...prevReport.fixes] : [];
  const roundBlock = lastAsked.length
    ? `# Review round (draft v${article.version})\nLast round you asked for these. For each one: if the draft now does it, do not list it again. If it does not, list it again in the same words, so the writer sees it is the same item. If the writer notes say an item was not applied because the brief, a live page or the documentation-link rule says otherwise, check that claim: when it is true, drop the item.\n${lastAsked.map((t) => `- ${t}`).join("\n")}\nFrom v3 on, do not add a new requirement that is not on this list unless it is a factual error, an invented claim or a failed code check. Style and SEO preferences you did not raise earlier must not block the draft now.`
    : "";
  const linksOnly = ["internal_links", "snippet"].includes(ticket.type)
    ? `# Scope of this ticket\nThis ticket changes only ${ticket.type === "snippet" ? "the snippet text" : "internal links"} on an existing page. The title, H1, meta and the rest of the copy are kept as they are. Score seo, structure and readiness on that work alone: never score them below 3 because the keyword is not in the title or because the page has no new TL;DR or FAQ sections.`
    : "";
  const docList = docUrls(ctx);
  const docsBlock = docList.length ? `# Documentation pages of the business (always allowed as links)\n${docList.map((u) => `- ${u}`).join("\n")}\nA link to one of these next to a privacy, security or data claim is required by code. Never ask to delete it, and never say it is missing from the brief's link list.` : "";
  // The business brief is the same for every review of the site, so it is sent as a cached prefix.
  const brief = await businessBrief(ctx, ["business", "qa"]);
  const prompt = [
    `# Ticket #${ticket.number}: ${ticket.title}\nType: ${ticket.type}\nPrimary keyword: ${ticket.keyword}\nExisting URL: ${ticket.targetUrl ?? "none (new page)"}`,
    `# Brief (the contract)\n${ticket.brief}`,
    live.length
      ? `# Live product pages on the website right now (latest truth)\nIf the draft OR the approved product facts disagree with these pages on prices, limits, trial length, plan contents or account rules, add a critical fail that names the outdated fact and says "update the approved facts in Settings".\n\n${live.map((l) => `## ${l.url}\n${l.text}`).join("\n\n")}`
      : "",
    roundBlock,
    linksOnly,
    docsBlock,
    `# Screenshot capture\n${!screenshotsAvailable(ctx.config, ctx.secrets) ? "Not available on this server. Product screenshots cannot be added by the writer." : screenshotFailedIn(article.notes) ? "Failed on the last attempt (see the writer notes). Do NOT require a screenshot and do not list it as a required fix; put it under manualFollowUps." : "Working on this server."}`,
    `# Code check results (already measured; do not re-measure)\n${det.checks.map((c) => `- [${c.passed ? "PASS" : c.critical ? "CRITICAL FAIL" : "WARN"}] ${c.label}: ${c.detail}`).join("\n")}`,
    `# Draft v${article.version}\nTitle: ${article.title}\nSlug: ${article.slug}\nMeta title: ${article.metaTitle}\nMeta description: ${article.metaDescription}\nImages: ${article.images.map((i) => `${i.alt} (${i.sourceUrl})`).join("; ") || "none"}\nWriter notes: ${article.notes || "none"}\n\n${article.bodyMarkdown}`,
    `Minimum total score to pass: ${config.qa.minScore}/40.
Return JSON: {"areaScores": {${AREAS.map((a) => `"${a}": 0-5`).join(", ")}}, "criticalFails": [..], "requiredFixes": [specific, section-level fixes the writer must make], "optionalImprovements": [..], "manualFollowUps": [things only a person can do; never blocks], "summary": "2-4 sentences"}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const detCritical = det.checks.filter((c) => c.critical && !c.passed);
  // The AI editor always runs, so the first review lists every issue at once. Otherwise problems surface one round at a time.
  const review = await ctx.llm("qa").json({ system: qaSystemFor(isPageUrl(ticket.targetUrl)), stablePrefix: brief, prompt, maxTokens: 48000, effort: "high" }, ReviewSchema);
  review.areaScores = floorAssetsScore(review.areaScores, det.checks);
  const score = Math.round(AREAS.reduce((n, a) => n + review.areaScores[a], 0));
  const lowAreas = AREAS.filter((a) => review.areaScores[a] < 3);
  const criticalFails = [...detCritical.map((c) => `${c.label}: ${c.detail}`), ...review.criticalFails];
  const passed = criticalFails.length === 0 && score >= config.qa.minScore && lowAreas.length === 0;

  const requiredFixes = [
    ...detCritical.map((c) => `${c.label}: ${c.detail}`),
    ...review.requiredFixes,
    ...lowAreas.map((a) => `Raise the "${a}" area score (now ${review.areaScores[a]}/5).`),
  ];

  const [report] = await ctx.db
    .insert(schema.qaReports)
    .values({
      siteId: ctx.site.id,
      ticketId: ticket.id,
      articleId: article.id,
      passed,
      score,
      readingGrade: det.readingGrade,
      checks: det.checks,
      areaScores: review.areaScores,
      criticalFails,
      requiredFixes: passed ? review.optionalImprovements : requiredFixes,
      summary: [autoFixNote, review.summary, review.manualFollowUps.length ? `Manual follow-ups (do not block publishing): ${review.manualFollowUps.join(" ")}` : ""]
        .filter(Boolean)
        .join("\n\n"),
    })
    .returning();
  // The reviewer's critical points become team lessons, so the next brief and writer avoid them.
  if (!passed) await recordQaLessons(ctx.db, ctx.site.id, review.criticalFails).catch((e) => ctx.log(`Could not save QA lessons: ${(e as Error).message}`));
  ctx.log(`QA ${passed ? "PASS" : "FAIL"}: ${score}/40, ${criticalFails.length} critical fails`);
  return report;
}
