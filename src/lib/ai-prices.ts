import "server-only";
import { and, eq, gte, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { schema } from "@/db";

// Prices in USD per 1M tokens. Claude: Anthropic API reference (cached 2026-10-06). OpenAI and Gemini: published price pages.
// Check the provider pages when prices change. Unknown models count as 0 and are shown as unpriced on the usage page.
type Price = { in: number; out: number; cacheRead: number; cacheWrite: number };

const PRICES: { match: string; price: Price }[] = [
  { match: "claude-opus-5-5", price: { in: 4, out: 20, cacheRead: 0.2, cacheWrite: 5 } },
  { match: "claude-opus-5", price: { in: 5, out: 25, cacheRead: 0.5, cacheWrite: 6.25 } },
  { match: "claude-sonnet-5-5", price: { in: 2, out: 10, cacheRead: 0.2, cacheWrite: 2.5 } },
  { match: "claude-sonnet-5", price: { in: 2, out: 10, cacheRead: 0.2, cacheWrite: 2.5 } },
  { match: "claude-haiku-5-5", price: { in: 0.1, out: 0.5, cacheRead: 0.01, cacheWrite: 0.125 } },
  { match: "gpt-5-mini", price: { in: 0.25, out: 2, cacheRead: 0.025, cacheWrite: 0.25 } },
  { match: "gpt-6.2-sol", price: { in: 1.25, out: 10, cacheRead: 0.125, cacheWrite: 1.25 } }, // UNVERIFIED: copied from gpt-5 price, check the OpenAI pricing page
  { match: "gemini-2.5-flash-lite", price: { in: 0.1, out: 0.4, cacheRead: 0.025, cacheWrite: 0.1 } }, // UNVERIFIED: check ai.google.dev
  { match: "gemini-2.5-flash", price: { in: 0.3, out: 2.5, cacheRead: 0.075, cacheWrite: 0.3 } },
];

/** The price for a model name, or null when the model is not in the table. Longest match wins. */
export function priceFor(model: string): Price | null {
  const hit = PRICES.filter((p) => model.startsWith(p.match)).sort((a, b) => b.match.length - a.match.length)[0];
  return hit?.price ?? null;
}

export function aiCostUsd(model: string, u: { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number }): number {
  const p = priceFor(model);
  if (!p) return 0;
  return (u.inputTokens * p.in + u.outputTokens * p.out + u.cacheReadTokens * p.cacheRead + u.cacheWriteTokens * p.cacheWrite) / 1_000_000;
}

/** OpenAI bills each ChatGPT web search on top of the tokens: $10 per 1,000 calls. UNVERIFIED against our own bill: check platform.openai.com/docs/pricing. */
export const CHATGPT_SEARCH_USD = 0.01;

/** Cost of ChatGPT web searches since `start`, for one site or for all sites. */
export async function chatgptSearchCostUsd(db: Db, start: Date, siteId?: string): Promise<number> {
  const [row] = await db
    .select({ units: sql<number>`coalesce(sum(${schema.usageEvents.units}), 0)`.mapWith(Number) })
    .from(schema.usageEvents)
    .where(
      and(
        eq(schema.usageEvents.kind, "ai_search"),
        eq(schema.usageEvents.provider, "chatgpt"),
        gte(schema.usageEvents.createdAt, start),
        siteId ? eq(schema.usageEvents.siteId, siteId) : undefined,
      ),
    );
  return (row?.units ?? 0) * CHATGPT_SEARCH_USD;
}

/** AI spend of one site in the current calendar month (UTC). The admin's monthly cap is checked against this. */
export async function monthlyAiSpendUsd(db: Db, siteId: string, now = new Date()): Promise<number> {
  return aiSpendSince(db, siteId, new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)));
}

/** AI spend of one site in the last 7 days. The admin's weekly cap is checked against this. */
export async function weeklyAiSpendUsd(db: Db, siteId: string, now = new Date()): Promise<number> {
  return aiSpendSince(db, siteId, new Date(now.getTime() - 7 * 24 * 3600_000));
}

/** AI spend of one site since `start`, summed per model. */
async function aiSpendSince(db: Db, siteId: string, start: Date): Promise<number> {
  const rows = await db
    .select({
      model: schema.usageEvents.model,
      input: sql<number>`coalesce(sum(${schema.usageEvents.inputTokens}), 0)`.mapWith(Number),
      output: sql<number>`coalesce(sum(${schema.usageEvents.outputTokens}), 0)`.mapWith(Number),
      cacheRead: sql<number>`coalesce(sum(${schema.usageEvents.cacheReadTokens}), 0)`.mapWith(Number),
      cacheWrite: sql<number>`coalesce(sum(${schema.usageEvents.cacheWriteTokens}), 0)`.mapWith(Number),
    })
    .from(schema.usageEvents)
    .where(and(eq(schema.usageEvents.siteId, siteId), eq(schema.usageEvents.kind, "ai"), gte(schema.usageEvents.createdAt, start)))
    .groupBy(schema.usageEvents.model);
  const tokens = rows.reduce(
    (n, r) => n + aiCostUsd(r.model, { inputTokens: r.input, outputTokens: r.output, cacheReadTokens: r.cacheRead, cacheWriteTokens: r.cacheWrite }),
    0,
  );
  return tokens + (await chatgptSearchCostUsd(db, start, siteId));
}
