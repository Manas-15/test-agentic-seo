import "server-only";
import { and, desc, eq, gt, gte, inArray, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type { Db } from "@/db";
import { schema } from "@/db";

const u = schema.usageEvents;

export type UsageTotals = {
  ai: { calls: number; input: number; output: number; cacheRead: number; cacheWrite: number };
  byModel: { model: string; provider: string; calls: number; input: number; output: number }[];
  byTask: { task: string; calls: number; input: number; output: number }[];
  external: { kind: string; provider: string; units: number }[];
};

const sum = (col: AnyPgColumn) => sql<number>`coalesce(sum(${col}), 0)`.mapWith(Number);

/** Usage totals for any filter (a job, a ticket, or a site and time range). */
export async function usageTotals(db: Db, where: SQL | undefined): Promise<UsageTotals> {
  const aiWhere = and(where, eq(u.kind, "ai"));
  const [ai] = await db
    .select({
      calls: sql<number>`count(*)`.mapWith(Number),
      input: sum(u.inputTokens),
      output: sum(u.outputTokens),
      cacheRead: sum(u.cacheReadTokens),
      cacheWrite: sum(u.cacheWriteTokens),
    })
    .from(u)
    .where(aiWhere);
  const byModel = await db
    .select({ model: u.model, provider: u.provider, calls: sql<number>`count(*)`.mapWith(Number), input: sum(u.inputTokens), output: sum(u.outputTokens) })
    .from(u)
    .where(aiWhere)
    .groupBy(u.model, u.provider)
    .orderBy(desc(sum(u.outputTokens)));
  const byTask = await db
    .select({ task: u.task, calls: sql<number>`count(*)`.mapWith(Number), input: sum(u.inputTokens), output: sum(u.outputTokens) })
    .from(u)
    .where(aiWhere)
    .groupBy(u.task)
    .orderBy(desc(sum(u.outputTokens)));
  const external = await db
    .select({ kind: u.kind, provider: u.provider, units: sql<number>`coalesce(sum(${u.units}), 0)`.mapWith(Number) })
    .from(u)
    .where(and(where, sql`${u.kind} <> 'ai'`))
    .groupBy(u.kind, u.provider)
    .orderBy(u.kind);
  return { ai, byModel, byTask, external };
}

/** Token totals per job, for the activity list. */
export async function usageByJob(db: Db, jobIds: string[]) {
  if (!jobIds.length) return new Map<string, { input: number; output: number; calls: number }>();
  const rows = await db
    .select({ jobId: u.jobId, input: sum(u.inputTokens), output: sum(u.outputTokens), calls: sql<number>`count(*)`.mapWith(Number) })
    .from(u)
    .where(and(inArray(u.jobId, jobIds), eq(u.kind, "ai")))
    .groupBy(u.jobId);
  return new Map(rows.map((r) => [r.jobId!, r]));
}

/** Daily token totals for a site since a date. */
export async function usageByDay(db: Db, siteId: string, since: Date) {
  return db
    .select({
      day: sql<string>`to_char(${u.createdAt}, 'YYYY-MM-DD')`,
      calls: sql<number>`count(*) filter (where ${u.kind} = 'ai')`.mapWith(Number),
      input: sum(u.inputTokens),
      output: sum(u.outputTokens),
      searches: sql<number>`coalesce(sum(${u.units}) filter (where ${u.kind} = 'serp'), 0)`.mapWith(Number),
      screenshots: sql<number>`coalesce(sum(${u.units}) filter (where ${u.kind} = 'screenshot'), 0)`.mapWith(Number),
    })
    .from(u)
    .where(and(eq(u.siteId, siteId), gt(u.createdAt, since)))
    .groupBy(sql`1`)
    .orderBy(desc(sql`1`));
}

export async function usageEventsFor(db: Db, where: SQL | undefined, limit = 200) {
  return db.select().from(u).where(where).orderBy(u.createdAt).limit(limit);
}

/** Credits a site spent (spends minus refunds) in each time window, e.g. one window per job. Windows without a finish run to `now`. */
export async function creditsSpentIn(db: Db, siteId: string, windows: { id: string; from: Date | null; to: Date | null }[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const valid = windows.filter((w) => w.from);
  if (!valid.length) return out;
  const t = schema.creditTransactions;
  const earliest = new Date(Math.min(...valid.map((w) => w.from!.getTime())));
  const rows = await db
    .select({ delta: t.delta, at: t.createdAt })
    .from(t)
    .where(and(eq(t.siteId, siteId), inArray(t.kind, ["spend", "refund"]), gte(t.createdAt, earliest)));
  const now = new Date();
  for (const w of valid) {
    const from = w.from!.getTime();
    const to = (w.to ?? now).getTime() + 2000;
    const n = rows.filter((r) => r.at.getTime() >= from && r.at.getTime() <= to).reduce((sum, r) => sum - r.delta, 0);
    if (n > 0) out.set(w.id, n);
  }
  return out;
}

/** Credit spends and refunds of a site since a date, newest first. */
export async function creditHistory(db: Db, siteId: string, since: Date, limit = 100) {
  const t = schema.creditTransactions;
  return db
    .select({ id: t.id, delta: t.delta, kind: t.kind, note: t.note, createdAt: t.createdAt })
    .from(t)
    .where(and(eq(t.siteId, siteId), inArray(t.kind, ["spend", "refund"]), gt(t.createdAt, since)))
    .orderBy(desc(t.createdAt))
    .limit(limit);
}
