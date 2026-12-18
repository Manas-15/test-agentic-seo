import { isBlogTicket } from "@/lib/blog-scope";
import { googleCredential } from "@/lib/integrations/google-credential";
import "server-only";
import { and, desc, eq, gt, inArray, or } from "drizzle-orm";
import { z } from "zod";
import { schema } from "@/db";
import type { TicketType } from "@/db/schema";
import { gscQuery, isoDate } from "@/lib/integrations/gsc";
import { keywordIdeas } from "@/lib/integrations/dataforseo";
import { autocompleteIdeas, autocompleteRequestCount, bingRelatedKeywords } from "@/lib/integrations/keywords-free";
import { countryCode } from "@/lib/site-config";
import { RESEARCH_SYSTEM } from "./prompts";
import { businessBrief, nextTicketNumber, OPEN_STATUSES, splitList, type AgentContext } from "./context";
import { hasDataForSeo, hasGsc, syncConversions, syncInventory } from "./inventory";
import { writeBrief } from "./brief";
import { batchStore } from "./batch";
import { onSiteOrigin } from "@/lib/site-url";
import { noNewSearchData } from "./skip";

const OpportunitySchema = z.object({
  type: z.enum(["new_content", "refresh", "landing_page", "comparison", "internal_links", "snippet"]),
  title: z.string(),
  keyword: z.string(),
  secondaryKeywords: z.array(z.string()).default([]),
  intent: z.string().default(""),
  targetUrl: z.string().nullable().default(null),
  proposedSlug: z.string().nullable().default(null),
  scores: z.record(z.string(), z.number()).default({}),
  total: z.number().default(0),
  priority: z.number().int().min(1).max(3).default(2),
  confidence: z.string().default("medium"),
  evidence: z.string().default(""),
  reason: z.string().default(""),
  alreadyTracked: z.boolean().default(false),
});

const ResearchSchema = z.object({
  summary: z.array(z.string()).default([]),
  opportunities: z.array(OpportunitySchema),
  doNotPursue: z.array(z.object({ keyword: z.string(), reason: z.string() })).default([]),
  dataGaps: z.array(z.string()).default([]),
});

export function normalizeKeyword(k: string) {
  return k.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Picks the tickets for one run from opportunities already sorted best first.
 * Both kinds every run: about half alternatives pages (comparison, at least one when want is 2 or more), the rest blog articles.
 * A shortfall of either kind is filled from the other, best first.
 */
export function splitPicks<T extends { type: string }>(ranked: T[], want: number): T[] {
  const altQuota = want >= 2 ? Math.max(1, Math.floor(want / 2)) : 0;
  const alts = ranked.filter((o) => o.type === "comparison").slice(0, altQuota);
  const articles = ranked.filter((o) => o.type !== "comparison").slice(0, want - alts.length);
  const picked = [...articles, ...alts];
  for (const o of ranked) {
    if (picked.length >= want) break;
    if (!picked.includes(o)) picked.push(o);
  }
  return picked;
}

/** The address of a new alternatives page: the site's own /alternatives/ section plus a slug from the proposed slug or keyword. */
export function alternativesUrl(siteUrl: string, opp: { proposedSlug: string | null; keyword: string }) {
  const base = (opp.proposedSlug || opp.keyword).replace(/^\/?alternatives\//i, "");
  const slug = normalizeKeyword(base).replace(/ /g, "-");
  return `${siteUrl.replace(/\/$/, "")}/alternatives/${slug}`;
}

export async function existingWork(ctx: AgentContext) {
  const since = new Date(Date.now() - 120 * 86400_000);
  return ctx.db
    .select({
      number: schema.tickets.number,
      title: schema.tickets.title,
      keyword: schema.tickets.keyword,
      targetUrl: schema.tickets.targetUrl,
      status: schema.tickets.status,
      type: schema.tickets.type,
    })
    .from(schema.tickets)
    .where(
      and(
        eq(schema.tickets.siteId, ctx.site.id),
        or(inArray(schema.tickets.status, [...OPEN_STATUSES]), gt(schema.tickets.completedAt, since)),
      ),
    )
    .orderBy(desc(schema.tickets.createdAt))
    .limit(300);
}

/** Step 2: weekly keyword opportunity research. Output is tickets with briefs. */
export async function runResearch(ctx: AgentContext) {
  const { db, site, config } = ctx;
  if (await noNewSearchData(ctx, site.lastResearchAt)) {
    ctx.log("No new Search Console data since the last research. Skipped to save AI usage.");
    return { created: [] as number[], considered: 0, skipped: true };
  }
  await syncInventory(ctx).catch((e) => ctx.log(`Inventory sync failed: ${(e as Error).message}`));
  await syncConversions(ctx).catch((e) => ctx.log(`Conversion sync failed: ${(e as Error).message}`));

  const sections: string[] = [await businessBrief(ctx, ["business", "research"])];

  // First-party search data.
  if (hasGsc(ctx)) {
    ctx.log("Reading Search Console queries (last 28 days)");
    ctx.track("search_console", "google", 1, "queries x pages");
    const rows = await gscQuery(googleCredential(ctx.secrets)!, config.gsc.property, {
      startDate: isoDate(31),
      endDate: isoDate(3),
      dimensions: ["query", "page"],
      rowLimit: 5000,
    });
    const interesting = rows
      .filter(
        (r) =>
          (r.position >= 8 && r.position <= 30 && r.impressions >= 20) ||
          (r.impressions > 200 && r.ctr < 0.01) ||
          (r.keys[0].split(" ").length >= 3 && r.impressions >= 30),
      )
      .sort((a, b) => b.impressions - a.impressions)
      .slice(0, 150);
    sections.push(
      `# Search Console: query | page | clicks | impressions | ctr% | position (page-2, low-CTR and long-tail rows only)\n` +
        interesting
          .map((r) => `${r.keys[0]} | ${r.keys[1]} | ${r.clicks} | ${r.impressions} | ${(r.ctr * 100).toFixed(1)} | ${r.position.toFixed(1)}`)
          .join("\n"),
    );
  } else {
    sections.push("# Search Console\nNot connected. Note this as a data gap.");
  }

  // Keyword ideas from every enabled source. Seeds: seed topics, else products, plus top converting page titles.
  const seeds = splitList(config.business.seedTopics);
  if (seeds.length === 0) seeds.push(...splitList(config.business.products).slice(0, 5));
  const gl = countryCode(config.market.locationName);
  const hl = config.market.languageCode || "en";
  const used: string[] = [];
  // Keywords competitors rank for and we do not, from the last competitor analysis (monthly, or run by hand on the Keywords page).
  const gapRows = await db
    .select()
    .from(schema.competitorKeywords)
    .where(eq(schema.competitorKeywords.siteId, ctx.site.id))
    .orderBy(desc(schema.competitorKeywords.opportunity))
    .limit(30);
  if (gapRows.length) {
    sections.push(
      `# Competitor keyword gaps: keyword | monthly volume | difficulty | gap | our position | competitors (position)\nThese are real keywords competitors rank in the top 20 for. "missing" means we have no page ranking. Prefer them when they fit the business.\n` +
        gapRows.map((g) => `${g.keyword} | ${g.volume ?? "?"} | ${g.difficulty ?? "?"} | ${g.kind} | ${g.ourPosition ?? "none"} | ${g.competitors.slice(0, 3).map((c) => `${c.domain} (${c.position})`).join(", ")}`).join("\n"),
    );
    used.push("Competitor gaps");
  }
  if (seeds.length) {
    if (config.keywords.dataforseo && hasDataForSeo(ctx)) {
      ctx.log(`DataForSEO keyword ideas for: ${seeds.slice(0, 20).join(", ")}`);
      try {
        const ideas = await keywordIdeas({ login: ctx.secrets.dataforseoLogin!, password: ctx.secrets.dataforseoPassword! }, seeds, config.market);
        ctx.track("keywords", "dataforseo", 1, `${ideas.length} ideas`);
        used.push("DataForSEO");
        sections.push(
          `# Keyword ideas (DataForSEO): keyword | monthly volume | difficulty 0-100 | intent\n` +
            ideas
              .slice(0, 150)
              .map((i) => `${i.keyword} | ${i.volume ?? "?"} | ${i.difficulty ?? "?"} | ${i.intent ?? "?"}`)
              .join("\n"),
        );
      } catch (e) {
        ctx.log(`DataForSEO keyword ideas failed: ${(e as Error).message}`);
      }
    }
    if (config.keywords.bing && ctx.secrets.bingApiKey) {
      ctx.log("Bing Webmaster related keywords");
      try {
        const ideas = await bingRelatedKeywords(ctx.secrets.bingApiKey, seeds, hl, gl);
        ctx.track("keywords", "bing", Math.min(seeds.length, 8), `${ideas.length} ideas`);
        used.push("Bing");
        sections.push(
          `# Related keywords (Bing Webmaster, Bing impressions in the last 90 days; use as a demand signal, Google volume is usually several times higher): keyword | Bing impressions\n` +
            ideas
              .slice(0, 150)
              .map((i) => `${i.keyword} | ${i.impressions ?? "?"}`)
              .join("\n"),
        );
      } catch (e) {
        ctx.log(`Bing keywords failed: ${(e as Error).message}`);
      }
    }
    if (config.keywords.autocomplete) {
      ctx.log(`Google Autocomplete ideas for: ${seeds.slice(0, 8).join(", ")}`);
      const ideas = await autocompleteIdeas(seeds, hl, gl);
      ctx.track("keywords", "google_autocomplete", autocompleteRequestCount(seeds), `${ideas.length} ideas`);
      if (ideas.length) {
        used.push("Google Autocomplete");
        sections.push(
          `# Google Autocomplete (real searches people type; no volumes, so judge demand from Search Console and the other sources)\n` +
            ideas
              .slice(0, 200)
              .map((i) => i.keyword)
              .join("\n"),
        );
      }
    }
  }
  if (!used.length) {
    sections.push("# Keyword data\nNo keyword source returned data. Use Search Console and the business context only, and list this as a data gap.");
  }
  ctx.log(`Keyword sources used: ${used.join(", ") || "none (Search Console only)"}`);

  // Site inventory.
  const inventory = await db
    .select()
    .from(schema.pages)
    .where(eq(schema.pages.siteId, site.id))
    .orderBy(desc(schema.pages.conversions), desc(schema.pages.clicks))
    .limit(250);
  sections.push(
    `# Existing pages: path | type | clicks | impressions | position | conversions\n` +
      inventory
        .map((p) => `${p.path} | ${p.pageType} | ${p.clicks} | ${p.impressions} | ${p.position?.toFixed(1) ?? "-"} | ${p.conversions}`)
        .join("\n"),
  );

  const work = await existingWork(ctx);
  sections.push(
    `# Open and recent tickets (do not duplicate these)\n` +
      (work.map((w) => `#${w.number} [${w.status}] ${w.type}: "${w.keyword}" ${w.targetUrl ?? ""}`).join("\n") || "(none)"),
  );
  if (config.business.avoidTopics) sections.push(`# Topics to avoid\n${config.business.avoidTopics}`);

  const want = config.schedule.ticketsPerResearch;
  sections.push(
    `Find the ${want * 2} best opportunities, ranked best first. Prefer topics similar to pages that bring conversions.
Include alternatives pages: at least ${Math.max(1, Math.floor(want / 2))} opportunities of type "comparison" for "alternatives to <competitor>" or "<brand> vs <competitor>" searches, using the competitors from the business profile (targetUrl null, proposedSlug "<competitor>-alternatives"). The rest are blog articles.
Return JSON: {"summary": [3-6 bullets], "opportunities": [{"type", "title" (working article title), "keyword", "secondaryKeywords", "intent", "targetUrl" (existing full URL for refresh/snippet/internal_links, else null), "proposedSlug", "scores": {"businessFit","evidence","demand","rankability","conversionPath","urgency","effort","risk"}, "total" (sum, 0-40), "priority" (1 high, 2 medium, 3 low), "confidence", "evidence" (numbers you used), "reason" (why it matters for the business), "alreadyTracked"}], "doNotPursue": [{"keyword","reason"}], "dataGaps": [..]}`,
  );

  ctx.log(`Scoring opportunities with ${ctx.llm("research").label}`);
  const result = await ctx.llm("research").batchJson(
    "research",
    { system: RESEARCH_SYSTEM, prompt: sections.join("\n\n"), maxTokens: 48000, effort: "medium" },
    ResearchSchema,
    batchStore(ctx),
  );

  const taken = new Set(work.map((w) => normalizeKeyword(w.keyword)));
  const takenUrls = new Set(work.filter((w) => w.targetUrl).map((w) => w.targetUrl!.replace(/\/+$/, "")));
  const ranked = result.opportunities
    .filter((o) => !o.alreadyTracked)
    .filter((o) => !taken.has(normalizeKeyword(o.keyword)))
    .filter((o) => !o.targetUrl || !takenUrls.has(o.targetUrl.replace(/\/+$/, "")))
    .sort((a, b) => a.priority - b.priority || b.total - a.total);
  const picked = splitPicks(ranked, want);

  const created: number[] = [];
  for (const opp of picked) {
    // An alternatives pick with no address gets one under /alternatives/, so the article lands on that section.
    const url = opp.type === "comparison" && !opp.targetUrl ? alternativesUrl(site.siteUrl, opp) : onSiteOrigin(site.siteUrl, opp.targetUrl);
    // Phase 1: blog articles and alternatives pages only.
    if (!isBlogTicket(opp.type, url)) continue;
    ctx.log(`Writing brief for "${opp.keyword}" (${opp.type})`);
    const { brief, serpData } = await writeBrief(ctx, opp);
    const number = await nextTicketNumber(db, site.id);
    await db.insert(schema.tickets).values({
      siteId: site.id,
      number,
      type: opp.type as TicketType,
      source: "research",
      status: "todo",
      priority: opp.priority,
      score: opp.total,
      title: opp.title,
      keyword: opp.keyword,
      secondaryKeywords: opp.secondaryKeywords,
      intent: opp.intent,
      targetUrl: url,
      proposedSlug: opp.proposedSlug,
      evidence: { evidence: opp.evidence, reason: opp.reason, scores: opp.scores, confidence: opp.confidence, serp: serpData },
      brief,
    });
    taken.add(normalizeKeyword(opp.keyword));
    created.push(number);
  }

  const summary = [...result.summary, `Created tickets: ${created.map((n) => `#${n}`).join(", ") || "none"}`].join("\n");
  await db.insert(schema.reports).values({
    siteId: site.id,
    kind: "research",
    summary,
    data: { opportunities: result.opportunities, doNotPursue: result.doNotPursue, dataGaps: result.dataGaps, created },
  });
  await db.update(schema.sites).set({ lastResearchAt: new Date() }).where(eq(schema.sites.id, site.id));
  ctx.log(summary);
  return { created, considered: result.opportunities.length };
}
