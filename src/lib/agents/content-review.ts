import "server-only";
import { and, desc, eq, isNull, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import { schema } from "@/db";
import type { ContentReview } from "@/db/schema";
import { fetchPageText } from "@/lib/integrations/sitemap";
import { OutOfCreditsError, explainShortfall, refundSiteCredits, spendSiteCredits } from "@/lib/billing/credits";
import { CREDIT_COST } from "@/lib/credits";
import { CONTENT_REVIEW_SYSTEM } from "./prompts";
import { businessBrief, type AgentContext } from "./context";

export const CONTENT_AREAS = ["intent", "depth", "structure", "voice", "accuracy", "freshness"] as const;
/** Articles one run reviews. Each costs credits, so a run stays small. */
export const ARTICLES_PER_REVIEW = 5;
/** An article reviewed more recently than this is skipped, unless the user picks it. */
const REVIEW_EVERY_DAYS = 60;

const ReviewSchema = z.object({
  areaScores: z.object(Object.fromEntries(CONTENT_AREAS.map((a) => [a, z.number().min(0).max(5)])) as Record<(typeof CONTENT_AREAS)[number], z.ZodNumber>),
  summary: z.string().default(""),
  strengths: z.array(z.string()).default([]),
  fixes: z.array(z.object({ priority: z.number().int().min(1).max(3).default(2), fix: z.string(), why: z.string().default("") })).default([]),
  mainKeyword: z.string().default(""),
  action: z.enum(["keep", "refresh", "rewrite"]).default("refresh"),
});

/** 0-100 from the six area scores. */
export function contentScore(areaScores: Record<string, number>): number {
  const total = CONTENT_AREAS.reduce((n, a) => n + (areaScores[a] ?? 0), 0);
  return Math.round((total / (CONTENT_AREAS.length * 5)) * 100);
}

/**
 * AI review of existing articles: reads the live page, scores it and lists the changes that matter. One credit per article.
 * payload.pageId reviews that page only; otherwise the next blog articles by search traffic that were not reviewed lately.
 */
export async function runContentReview(ctx: AgentContext, payload: { pageId?: string } = {}) {
  const { db, site } = ctx;
  const since = new Date(Date.now() - REVIEW_EVERY_DAYS * 86_400_000);
  const pages = payload.pageId
    ? await db.select().from(schema.pages).where(and(eq(schema.pages.siteId, site.id), eq(schema.pages.id, payload.pageId))).limit(1)
    : await db
        .select()
        .from(schema.pages)
        .where(and(eq(schema.pages.siteId, site.id), eq(schema.pages.pageType, "blog"), or(isNull(schema.pages.contentReviewedAt), lt(schema.pages.contentReviewedAt, since))))
        .orderBy(desc(schema.pages.impressions), sql`${schema.pages.contentReviewedAt} asc nulls first`)
        .limit(ARTICLES_PER_REVIEW);
  if (pages.length === 0) {
    throw new Error(payload.pageId ? "That page was not found." : "No blog articles to review. Either all were reviewed in the last 60 days, or the sitemap has no blog pages yet.");
  }

  const brief = await businessBrief(ctx, ["business", "qa"]);
  const note = (p: { path: string }) => `Article review: ${p.path}`.slice(0, 120);
  let reviewed = 0;
  let outOfCredits = "";
  for (const [i, p] of pages.entries()) {
    if (!(await spendSiteCredits(db, site.id, CREDIT_COST.articleReview, note(p)))) {
      outOfCredits = await explainShortfall(db, site.id, CREDIT_COST.articleReview);
      break;
    }
    try {
      const page = await fetchPageText(p.url, 14_000);
      if (!page || page.text.split(/\s+/).length < 120) {
        await refundSiteCredits(db, site.id, CREDIT_COST.articleReview, `Not reviewed (page unreadable): ${p.path}`.slice(0, 120));
        ctx.log(`${i + 1}/${pages.length} ${p.path}: skipped, the page could not be read or has almost no text`);
        continue;
      }
      const metrics = p.impressions ? `${p.clicks} clicks, ${p.impressions} impressions, CTR ${(p.ctr * 100).toFixed(1)}%, average position ${p.position?.toFixed(1) ?? "n/a"} (last 28 days)` : "no Search Console data for this page";
      const prompt = [
        `# Article to review\nURL: ${p.url}\nTitle tag: ${page.title}\nMeta description: ${page.metaDescription || "(none)"}\nSearch performance: ${metrics}\nOn-page audit score: ${p.seoScore ?? "not audited"}/100`,
        `# Page text\n${page.text}`,
        `Return JSON: {"areaScores": {${CONTENT_AREAS.map((a) => `"${a}": 0-5`).join(", ")}}, "summary": "2-3 sentences", "strengths": [up to 3 short items], "fixes": [{"priority": 1-3, "fix": "what to change", "why": "why it matters"}] (max 6), "mainKeyword": "the search phrase this article should rank for", "action": "keep|refresh|rewrite"}`,
      ].join("\n\n");
      const r = await ctx.llm("qa").json({ system: CONTENT_REVIEW_SYSTEM, stablePrefix: brief, prompt, maxTokens: 12_000, effort: "medium" }, ReviewSchema);
      const review: ContentReview = {
        areaScores: r.areaScores,
        summary: r.summary,
        strengths: r.strengths.slice(0, 3),
        fixes: r.fixes.slice(0, 6).map((f) => ({ ...f, priority: f.priority as 1 | 2 | 3 })),
        mainKeyword: r.mainKeyword,
        action: r.action,
        model: ctx.llm("qa").label,
      };
      const score = contentScore(r.areaScores);
      await db.update(schema.pages).set({ contentScore: score, contentReview: review, contentReviewedAt: new Date(), title: page.title || p.title }).where(eq(schema.pages.id, p.id));
      reviewed++;
      ctx.log(`${i + 1}/${pages.length} ${p.path}: ${score}/100, ${r.action}`);
    } catch (e) {
      await refundSiteCredits(db, site.id, CREDIT_COST.articleReview, `Review failed: ${p.path}`.slice(0, 120));
      throw e;
    }
  }
  if (reviewed === 0 && outOfCredits) throw new OutOfCreditsError(outOfCredits);
  if (outOfCredits) ctx.log(`Stopped early: ${outOfCredits}`);
  return { reviewed, creditsUsed: reviewed * CREDIT_COST.articleReview };
}
