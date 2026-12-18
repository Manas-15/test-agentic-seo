import "server-only";
import { and, desc, eq, gt, inArray, or } from "drizzle-orm";
import type { Db } from "@/db";
import { schema } from "@/db";
import type { AiPrompt } from "@/db/schema";
import { latestRounds, VISIBLE_RATE, type Round } from "@/lib/prompt-rounds";
import { daysAgo } from "@/lib/time";

/**
 * Every AI assistant we check prompts in. To track another one (Perplexity, for example), add it here,
 * add it to the engine type on ai_prompt_checks, and add its check function in lib/agents/ai-prompts.ts.
 * The admin library and the site impact page pick it up from this list.
 */
export const PROMPT_ENGINES = [
  { id: "chatgpt", label: "ChatGPT" },
  { id: "gemini", label: "Gemini" },
] as const;
export type PromptEngine = (typeof PROMPT_ENGINES)[number]["id"];

export type EngineRounds = Partial<Record<PromptEngine, Round>>;

/** Latest round per engine for one prompt, read from a map keyed "promptId:engine". */
export function roundsFor(latest: Map<string, Round>, promptId: string): EngineRounds {
  const out: EngineRounds = {};
  for (const e of PROMPT_ENGINES) {
    const r = latest.get(`${promptId}:${e.id}`);
    if (r) out[e.id] = r;
  }
  return out;
}

/** True when the site is named or cited in enough runs of this round to count as visible. */
export function isVisible(r?: Round) {
  return Boolean(r && r.runs > 0 && r.rate >= VISIBLE_RATE);
}

export type LibraryRow = {
  prompt: AiPrompt;
  site: { id: string; name: string; siteUrl: string };
  rounds: EngineRounds;
};

/** Every active prompt across all tenants (or one site), with the latest round per engine. */
export async function promptLibrary(db: Db, siteId?: string): Promise<LibraryRow[]> {
  const base = await db
    .select({
      prompt: schema.aiPrompts,
      site: { id: schema.sites.id, name: schema.sites.name, siteUrl: schema.sites.siteUrl },
    })
    .from(schema.aiPrompts)
    .innerJoin(schema.sites, eq(schema.sites.id, schema.aiPrompts.siteId))
    .where(and(eq(schema.aiPrompts.active, true), siteId ? eq(schema.aiPrompts.siteId, siteId) : undefined))
    .orderBy(schema.sites.name, desc(schema.aiPrompts.demand));
  if (!base.length) return [];

  const checks = await db
    .select()
    .from(schema.aiPromptChecks)
    .where(and(inArray(schema.aiPromptChecks.promptId, base.map((b) => b.prompt.id)), gt(schema.aiPromptChecks.createdAt, daysAgo(60))));
  const latest = latestRounds(checks);
  return base.map((b) => ({ ...b, rounds: roundsFor(latest, b.prompt.id) }));
}

export type ImpactStatus = "showing" | "not_yet" | "waiting";

export type ImpactPrompt = {
  prompt: AiPrompt;
  /** Latest round before the page went live. */
  before: EngineRounds;
  /** Latest round since the page went live. */
  after: EngineRounds;
  /** showing: named or cited since going live. not_yet: checked since, not visible. waiting: no check since going live yet. */
  status: ImpactStatus;
};

export type LiveItem = {
  id: string;
  number: number;
  title: string;
  type: string;
  publishedUrl: string | null;
  liveAt: Date;
  prompts: ImpactPrompt[];
};

/**
 * Content the team has published for this site, and for each prompt it answers: how the AI answers looked
 * before the page went live, and whether they show the site since.
 */
export async function liveContentImpact(db: Db, siteId: string): Promise<LiveItem[]> {
  const live = await db
    .select({
      id: schema.tickets.id,
      number: schema.tickets.number,
      title: schema.tickets.title,
      type: schema.tickets.type,
      publishedUrl: schema.tickets.publishedUrl,
      completedAt: schema.tickets.completedAt,
      updatedAt: schema.tickets.updatedAt,
    })
    .from(schema.tickets)
    .where(and(eq(schema.tickets.siteId, siteId), eq(schema.tickets.status, "published")))
    .orderBy(desc(schema.tickets.completedAt));
  if (!live.length) return [];

  const ticketIds = live.map((t) => t.id);
  const prompts = await db
    .select()
    .from(schema.aiPrompts)
    .where(
      and(
        eq(schema.aiPrompts.siteId, siteId),
        eq(schema.aiPrompts.active, true),
        or(inArray(schema.aiPrompts.gapTicketId, ticketIds), inArray(schema.aiPrompts.mappedTicketId, ticketIds)),
      ),
    );
  const checks = prompts.length
    ? await db
        .select()
        .from(schema.aiPromptChecks)
        .where(and(inArray(schema.aiPromptChecks.promptId, prompts.map((p) => p.id)), gt(schema.aiPromptChecks.createdAt, daysAgo(120))))
    : [];

  return live.map((t) => {
    const liveAt = t.completedAt ?? t.updatedAt;
    const linked = prompts.filter((p) => p.gapTicketId === t.id || p.mappedTicketId === t.id);
    const items: ImpactPrompt[] = linked.map((p) => {
      const mine = checks.filter((c) => c.promptId === p.id);
      const before = roundsFor(latestRounds(mine.filter((c) => new Date(c.createdAt) < liveAt)), p.id);
      const after = roundsFor(latestRounds(mine.filter((c) => new Date(c.createdAt) >= liveAt)), p.id);
      const checked = PROMPT_ENGINES.map((e) => after[e.id]).filter((r): r is Round => Boolean(r && r.runs > 0));
      const status: ImpactStatus = checked.length === 0 ? "waiting" : checked.some((r) => r.rate >= VISIBLE_RATE) ? "showing" : "not_yet";
      return { prompt: p, before, after, status };
    });
    const order: Record<ImpactStatus, number> = { showing: 0, not_yet: 1, waiting: 2 };
    items.sort((a, b) => order[a.status] - order[b.status]);
    return { id: t.id, number: t.number, title: t.title, type: t.type, publishedUrl: t.publishedUrl, liveAt, prompts: items };
  });
}
