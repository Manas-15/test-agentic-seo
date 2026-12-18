import "server-only";
import { and, eq, gt, sql } from "drizzle-orm";
import { schema } from "@/db";
import { hasGsc } from "./inventory";
import type { AgentContext } from "./context";

/**
 * True when the site has Search Console data but none newer than the last run. A weekly research or audit
 * would then give the same answer, so it is skipped to save AI usage. Sites without Search Console never skip.
 */
export async function noNewSearchData(ctx: AgentContext, lastRun: Date | null): Promise<boolean> {
  if (!lastRun || !hasGsc(ctx)) return false;
  const [any] = await ctx.db
    .select({ n: sql<number>`count(*)`.mapWith(Number) })
    .from(schema.gscDaily)
    .where(eq(schema.gscDaily.siteId, ctx.site.id))
    .limit(1);
  if (!any?.n) return false;
  const since = lastRun.toISOString().slice(0, 10);
  const [newer] = await ctx.db
    .select({ n: sql<number>`count(*)`.mapWith(Number) })
    .from(schema.gscDaily)
    .where(and(eq(schema.gscDaily.siteId, ctx.site.id), gt(schema.gscDaily.date, since)))
    .limit(1);
  return !newer?.n;
}
