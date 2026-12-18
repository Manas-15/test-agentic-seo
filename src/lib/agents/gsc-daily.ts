import { googleCredential } from "@/lib/integrations/google-credential";
import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { schema } from "@/db";
import { gscQuery, isoDate, type GscRow } from "@/lib/integrations/gsc";
import type { AgentContext } from "./context";
import { hasGsc } from "./inventory";

/** First pull loads this many days of history. Later pulls re-read the recent days, because Google finalizes them late. */
export const GSC_BACKFILL_DAYS = 90;
const REFRESH_DAYS = 10;
const PAGE_SIZE = 25000;

async function allRows(ctx: AgentContext, startDate: string, endDate: string, dimensions: ("date" | "page")[]) {
  const out: GscRow[] = [];
  for (let startRow = 0; ; startRow += PAGE_SIZE) {
    ctx.track("search_console", "google", 1, dimensions.join("+"));
    const rows = await gscQuery(googleCredential(ctx.secrets)!, ctx.config.gsc.property, {
      startDate,
      endDate,
      dimensions,
      rowLimit: PAGE_SIZE,
      startRow,
    });
    out.push(...rows);
    if (rows.length < PAGE_SIZE) return out;
  }
}

/** Daily pull of Search Console clicks and impressions: the site total per day and each page per day. */
export async function syncGscDaily(ctx: AgentContext) {
  const { db, site } = ctx;
  if (!hasGsc(ctx)) throw new Error("Connect Search Console first (Settings > Search Console).");

  const [have] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.gscDaily)
    .where(and(eq(schema.gscDaily.siteId, site.id), eq(schema.gscDaily.page, "")));
  const days = have.n > 0 ? REFRESH_DAYS : GSC_BACKFILL_DAYS;
  // Final data lags about 2 days.
  const startDate = isoDate(days + 1);
  const endDate = isoDate(2);
  ctx.log(`Reading Search Console daily numbers ${startDate} to ${endDate} (${ctx.config.gsc.property})`);

  const totals = await allRows(ctx, startDate, endDate, ["date"]);
  const pages = await allRows(ctx, startDate, endDate, ["date", "page"]);
  ctx.log(`Site totals: ${totals.length} days. Page rows: ${pages.length}.`);

  const values = [
    ...totals.map((r) => ({ date: r.keys[0], page: "", r })),
    ...pages.map((r) => ({ date: r.keys[0], page: r.keys[1], r })),
  ].map(({ date, page, r }) => ({
    siteId: site.id,
    date,
    page,
    clicks: Math.round(r.clicks),
    impressions: Math.round(r.impressions),
    ctr: r.ctr,
    position: r.position,
  }));
  for (let i = 0; i < values.length; i += 500) {
    await db
      .insert(schema.gscDaily)
      .values(values.slice(i, i + 500))
      .onConflictDoUpdate({
        target: [schema.gscDaily.siteId, schema.gscDaily.date, schema.gscDaily.page],
        set: {
          clicks: sql`excluded.clicks`,
          impressions: sql`excluded.impressions`,
          ctr: sql`excluded.ctr`,
          position: sql`excluded.position`,
        },
      });
  }
  await db.update(schema.sites).set({ lastGscDailyAt: new Date() }).where(eq(schema.sites.id, site.id));

  const last = totals.map((r) => r.keys[0]).sort().at(-1);
  return { days: totals.length, pageRows: pages.length, latestDay: last ?? null };
}
