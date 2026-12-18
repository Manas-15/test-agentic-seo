import { googleCredential } from "@/lib/integrations/google-credential";
import "server-only";
import { and, desc, eq, gt } from "drizzle-orm";
import { schema } from "@/db";
import { inspectUrl } from "@/lib/integrations/gsc-inspect";
import { diagnose } from "@/lib/seo/indexing";
import type { AgentContext } from "./context";

// How many pages one run inspects. Search Console allows about 2,000 inspections a day per property.
export const PAGES_PER_RUN = 40;

/**
 * Checks the next batch of the most important pages with Search Console and stores the diagnosis for each.
 * Runs as the background "indexing" job, so the page does not wait for the slow Search Console calls.
 */
export async function runIndexingCheck(ctx: AgentContext) {
  const { db, site, config, secrets } = ctx;
  const credential = googleCredential(secrets);
  if (!config.gsc.property || !credential) throw new Error("Connect Google Search Console first (Settings > Search Console).");

  // Next batch: the most important pages (most impressions) that have not been checked in the last day.
  const [allPages, recent] = await Promise.all([
    db.select().from(schema.pages).where(eq(schema.pages.siteId, site.id)).orderBy(desc(schema.pages.impressions)),
    db.select({ url: schema.indexingChecks.url }).from(schema.indexingChecks).where(and(eq(schema.indexingChecks.siteId, site.id), gt(schema.indexingChecks.checkedAt, new Date(Date.now() - 24 * 3600_000)))),
  ]);
  if (allPages.length === 0) throw new Error("No pages found yet. Wait for the sitemap scan, then run the check again.");
  const done = new Set(recent.map((r) => r.url));
  const pages = allPages.filter((p) => !done.has(p.url)).slice(0, PAGES_PER_RUN);
  if (pages.length === 0) throw new Error("Every page was checked in the last day. Try again tomorrow.");

  ctx.log(`Checking ${pages.length} page${pages.length === 1 ? "" : "s"} with Search Console`);
  const counts: Record<string, number> = {};
  for (const [i, p] of pages.entries()) {
    let values;
    try {
      const r = await inspectUrl(credential, config.gsc.property, p.url);
      const d = diagnose(r);
      values = {
        siteId: site.id,
        url: p.url,
        verdict: r.verdict ?? "",
        coverageState: r.coverageState ?? "",
        indexingState: r.indexingState ?? "",
        robotsState: r.robotsTxtState ?? "",
        pageFetchState: r.pageFetchState ?? "",
        lastCrawlTime: r.lastCrawlTime ?? null,
        category: d.category,
        reason: d.reason,
        fix: d.fix,
        checkedAt: new Date(),
      };
    } catch (e) {
      values = {
        siteId: site.id,
        url: p.url,
        category: "unknown" as const,
        reason: `Could not check this page: ${(e as Error).message}`,
        fix: "Run the check again later. If it keeps failing, check the Search Console connection in Settings.",
        checkedAt: new Date(),
      };
    }
    await db
      .insert(schema.indexingChecks)
      .values(values)
      .onConflictDoUpdate({
        target: [schema.indexingChecks.siteId, schema.indexingChecks.url],
        set: { ...values, ticketId: null, handedOffAt: null },
      });
    counts[values.category] = (counts[values.category] ?? 0) + 1;
    ctx.log(`${i + 1}/${pages.length} ${new URL(p.url).pathname || "/"}: ${values.category}`);
  }
  return { checked: pages.length, ...counts };
}
