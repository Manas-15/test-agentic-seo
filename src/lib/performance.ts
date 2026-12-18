import "server-only";
import { and, between, eq, inArray, ne, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { schema } from "@/db";

export type DayPoint = { date: string; clicks: number; impressions: number; ctr: number; position: number | null };
export type Metric = "clicks" | "impressions";
export type Compare = "day" | "week";

/** "2026-10-20" plus n days. */
export function addDays(date: string, n: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
}

/** Newest day with Search Console data for the site. */
export async function latestGscDay(db: Db, siteId: string) {
  const [row] = await db
    .select({ d: sql<string | null>`max(${schema.gscDaily.date})` })
    .from(schema.gscDaily)
    .where(and(eq(schema.gscDaily.siteId, siteId), eq(schema.gscDaily.page, "")));
  return row?.d ?? null;
}

/** Site totals per day, oldest first. Days that Google left out (no impressions) come back as zero. */
export async function siteSeries(db: Db, siteId: string, lastDay: string, days: number): Promise<DayPoint[]> {
  const first = addDays(lastDay, -(days - 1));
  const rows = await db
    .select()
    .from(schema.gscDaily)
    .where(and(eq(schema.gscDaily.siteId, siteId), eq(schema.gscDaily.page, ""), between(schema.gscDaily.date, first, lastDay)));
  const byDate = new Map(rows.map((r) => [r.date, r]));
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(first, i);
    const r = byDate.get(date);
    return { date, clicks: r?.clicks ?? 0, impressions: r?.impressions ?? 0, ctr: r?.ctr ?? 0, position: r?.position ?? null };
  });
}

export type Period = { clicks: number; impressions: number; ctr: number; position: number | null };

/** Sums a run of days. Position is weighted by impressions, as Search Console does. */
export function sumPeriod(points: DayPoint[]): Period {
  const clicks = points.reduce((n, p) => n + p.clicks, 0);
  const impressions = points.reduce((n, p) => n + p.impressions, 0);
  const posWeight = points.reduce((n, p) => n + (p.position ?? 0) * p.impressions, 0);
  return { clicks, impressions, ctr: impressions ? clicks / impressions : 0, position: impressions ? posWeight / impressions : null };
}

/** The current and previous period for a comparison that ends on lastDay. */
export function periods(lastDay: string, compare: Compare) {
  const len = compare === "day" ? 1 : 7;
  return {
    cur: { start: addDays(lastDay, -(len - 1)), end: lastDay },
    prev: { start: addDays(lastDay, -(2 * len - 1)), end: addDays(lastDay, -len) },
  };
}

export type PageMove = {
  page: string;
  cur: Period;
  prev: Period;
  delta: number;
  /** null when the page had nothing in the previous period. */
  pct: number | null;
};

function period(clicks: number, impressions: number, posWeight: number): Period {
  return { clicks, impressions, ctr: impressions ? clicks / impressions : 0, position: impressions ? posWeight / impressions : null };
}

/** Every page with numbers in either period, with its change in the chosen metric. */
export async function pageMoves(db: Db, siteId: string, lastDay: string, compare: Compare, metric: Metric): Promise<PageMove[]> {
  const { cur, prev } = periods(lastDay, compare);
  const d = schema.gscDaily;
  const inCur = sql`${d.date} between ${cur.start} and ${cur.end}`;
  const inPrev = sql`${d.date} between ${prev.start} and ${prev.end}`;
  const rows = await db
    .select({
      page: d.page,
      curClicks: sql<number>`coalesce(sum(case when ${inCur} then ${d.clicks} end), 0)::int`,
      prevClicks: sql<number>`coalesce(sum(case when ${inPrev} then ${d.clicks} end), 0)::int`,
      curImpr: sql<number>`coalesce(sum(case when ${inCur} then ${d.impressions} end), 0)::int`,
      prevImpr: sql<number>`coalesce(sum(case when ${inPrev} then ${d.impressions} end), 0)::int`,
      curPos: sql<number>`coalesce(sum(case when ${inCur} then ${d.position} * ${d.impressions} end), 0)::float8`,
      prevPos: sql<number>`coalesce(sum(case when ${inPrev} then ${d.position} * ${d.impressions} end), 0)::float8`,
    })
    .from(d)
    .where(and(eq(d.siteId, siteId), ne(d.page, ""), between(d.date, prev.start, cur.end)))
    .groupBy(d.page);
  return rows.map((r) => {
    const c = period(r.curClicks, r.curImpr, r.curPos);
    const p = period(r.prevClicks, r.prevImpr, r.prevPos);
    const delta = c[metric] - p[metric];
    return { page: r.page, cur: c, prev: p, delta, pct: p[metric] ? delta / p[metric] : null };
  });
}

/** The pages that went up most and down most. */
export function splitMovers(moves: PageMove[], limit = 20) {
  const up = moves.filter((m) => m.delta > 0).sort((a, b) => b.delta - a.delta || b.cur.impressions - a.cur.impressions);
  const down = moves.filter((m) => m.delta < 0).sort((a, b) => a.delta - b.delta || b.prev.impressions - a.prev.impressions);
  return { up: up.slice(0, limit), down: down.slice(0, limit), upCount: up.length, downCount: down.length, flat: moves.length - up.length - down.length };
}

/** Daily values of one metric for some pages over the last n days (for sparklines). */
export async function pageSparks(db: Db, siteId: string, pages: string[], lastDay: string, days: number, metric: Metric) {
  const out = new Map<string, number[]>();
  if (!pages.length) return out;
  const first = addDays(lastDay, -(days - 1));
  const rows = await db
    .select({ page: schema.gscDaily.page, date: schema.gscDaily.date, v: schema.gscDaily[metric] })
    .from(schema.gscDaily)
    .where(and(eq(schema.gscDaily.siteId, siteId), inArray(schema.gscDaily.page, pages), between(schema.gscDaily.date, first, lastDay)));
  for (const p of pages) out.set(p, Array(days).fill(0));
  for (const r of rows) {
    const i = Math.round((Date.parse(r.date) - Date.parse(first)) / 86400_000);
    out.get(r.page)![i] = r.v;
  }
  return out;
}
