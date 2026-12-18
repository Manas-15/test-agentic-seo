import { googleCredential } from "@/lib/integrations/google-credential";
import "server-only";
import { and, eq, notInArray, sql } from "drizzle-orm";
import { schema } from "@/db";
import { rankedKeywords } from "@/lib/integrations/dataforseo";
import { gscQuery, isoDate } from "@/lib/integrations/gsc";
import { parseCompetitors } from "@/lib/integrations/ai-assistants";
import { computeGaps, normalizeKw, type RankedKeyword } from "@/lib/seo/keyword-gap";
import { hasDataForSeo, hasGsc } from "./inventory";
import type { AgentContext } from "./context";

/** Competitors read per run. Each one is a paid DataForSEO request on the site's own account. */
export const MAX_COMPETITORS = 5;
const KEEP_GAPS = 200;

const bare = (host: string) => host.replace(/^www\./, "").toLowerCase();

/**
 * Finds keywords the site's competitors rank for in the top 20 that the site does not rank for (or ranks far lower for).
 * Needs DataForSEO and at least one competitor with a website in the business profile. It uses no AI and no credits.
 */
export async function runCompetitorAnalysis(ctx: AgentContext) {
  const { db, site, config, secrets } = ctx;
  if (!hasDataForSeo(ctx)) throw new Error("Competitor analysis needs DataForSEO. Add your login in Settings, under Data services.");
  const own = bare(new URL(site.siteUrl).hostname);
  const rivals = parseCompetitors(config.business.competitors)
    .filter((c) => c.domain && bare(c.domain) !== own)
    .slice(0, MAX_COMPETITORS);
  if (rivals.length === 0) throw new Error('No competitors with a website yet. Add them in Settings > Business, one per line like "Name - https://example.com".');
  const creds = { login: secrets.dataforseoLogin!, password: secrets.dataforseoPassword! };
  const market = config.market;
  let calls = 0;

  // What our own site ranks for: DataForSEO's view, plus Search Console when connected (it is exact for our own site).
  ctx.log(`Reading what ${own} ranks for`);
  const ownMap = new Map<string, { position: number; url: string }>();
  try {
    for (const r of await rankedKeywords(creds, own, market, { limit: 1000, maxPosition: 100 })) {
      const k = normalizeKw(r.keyword);
      const cur = ownMap.get(k);
      if (!cur || r.position < cur.position) ownMap.set(k, { position: r.position, url: r.url });
    }
    calls++;
  } catch (e) {
    ctx.log(`Could not read our own rankings from DataForSEO: ${(e as Error).message}`);
  }
  if (hasGsc(ctx)) {
    try {
      const rows = await gscQuery(googleCredential(secrets)!, config.gsc.property, { startDate: isoDate(31), endDate: isoDate(3), dimensions: ["query", "page"], rowLimit: 5000 });
      ctx.track("search_console", "google", 1, "queries for competitor gaps");
      for (const r of rows) {
        const k = normalizeKw(r.keys[0]);
        const cur = ownMap.get(k);
        if (!cur || r.position < cur.position) ownMap.set(k, { position: r.position, url: r.keys[1] });
      }
    } catch (e) {
      ctx.log(`Search Console rankings skipped: ${(e as Error).message}`);
    }
  }
  if (ownMap.size === 0) ctx.log("No rankings known for our own site yet, so every competitor keyword will show as missing.");

  const results: { domain: string; rows: RankedKeyword[] }[] = [];
  for (const c of rivals) {
    ctx.log(`Reading what ${c.domain} ranks for`);
    try {
      const rows = await rankedKeywords(creds, bare(c.domain), market, { limit: 300, maxPosition: 20, minVolume: 30 });
      calls++;
      results.push({ domain: bare(c.domain), rows });
      ctx.log(`${c.domain}: ${rows.length} keywords in the top 20`);
    } catch (e) {
      ctx.log(`${c.domain} failed: ${(e as Error).message}`);
    }
  }
  ctx.track("keywords", "dataforseo", calls, "competitor keywords");
  if (results.length === 0) throw new Error("DataForSEO did not return keywords for any competitor. Check the competitor websites and your DataForSEO balance.");

  const gaps = computeGaps(ownMap, results, {
    competitorBrands: rivals,
    ownBrands: [{ name: site.name, domain: own }],
  }).slice(0, KEEP_GAPS);

  // Replace the old analysis. A keyword that already has a ticket keeps it.
  const keys = gaps.map((g) => g.keyword);
  if (keys.length) await db.delete(schema.competitorKeywords).where(and(eq(schema.competitorKeywords.siteId, site.id), notInArray(schema.competitorKeywords.keyword, keys)));
  else await db.delete(schema.competitorKeywords).where(eq(schema.competitorKeywords.siteId, site.id));
  for (let i = 0; i < gaps.length; i += 100) {
    await db
      .insert(schema.competitorKeywords)
      .values(
        gaps.slice(i, i + 100).map((g) => ({
          siteId: site.id,
          keyword: g.keyword,
          volume: g.volume,
          difficulty: g.difficulty == null ? null : Math.round(g.difficulty),
          cpc: g.cpc,
          intent: g.intent,
          kind: g.kind,
          ourPosition: g.ourPosition == null ? null : Math.round(g.ourPosition),
          ourUrl: g.ourUrl,
          competitors: g.competitors,
          opportunity: g.opportunity,
        })),
      )
      .onConflictDoUpdate({
        target: [schema.competitorKeywords.siteId, schema.competitorKeywords.keyword],
        set: {
          volume: sql`excluded.volume`,
          difficulty: sql`excluded.difficulty`,
          cpc: sql`excluded.cpc`,
          intent: sql`excluded.intent`,
          kind: sql`excluded.kind`,
          ourPosition: sql`excluded.our_position`,
          ourUrl: sql`excluded.our_url`,
          competitors: sql`excluded.competitors`,
          opportunity: sql`excluded.opportunity`,
          updatedAt: new Date(),
        },
      });
  }
  const count = (k: string) => gaps.filter((g) => g.kind === k).length;
  ctx.log(`${gaps.length} gaps: ${count("missing")} missing, ${count("weak")} weak, ${count("behind")} behind a competitor.`);
  return { gaps: gaps.length, missing: count("missing"), weak: count("weak"), behind: count("behind"), competitors: results.length, requests: calls };
}
