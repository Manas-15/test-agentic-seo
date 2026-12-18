import { isBlogTicket } from "@/lib/blog-scope";
import { googleCredential } from "@/lib/integrations/google-credential";
import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { schema } from "@/db";
import type { AiPrompt, AiPromptCheck, TicketType } from "@/db/schema";
import { summarizeRound, VISIBLE_RATE, type Round } from "@/lib/prompt-rounds";
import { gscQuery, isoDate } from "@/lib/integrations/gsc";
import { searchVolume } from "@/lib/integrations/dataforseo";
import { analyzeAnswer, askChatGpt, askGemini, parseCompetitors, type AssistantAnswer } from "@/lib/integrations/ai-assistants";
import { PLAN_ENGINES, siteLimits, webSearchAllowed } from "@/lib/plans";
import { explainShortfall, spendSiteCredits } from "@/lib/billing/credits";
import { CREDIT_COST } from "@/lib/credits";
import { classifyAiError, raiseAlert } from "@/lib/alerts";
import { countryCode } from "@/lib/site-config";
import { recordAiUsage } from "@/lib/usage";
import { businessBrief, findOpenTicketForUrl, nextTicketNumber, OPEN_STATUSES, type AgentContext } from "./context";
import { hasDataForSeo, hasGsc } from "./inventory";
import { normalizeKeyword } from "./research";
import { batchStore } from "./batch";
import { onSiteOrigin } from "@/lib/site-url";

const PromptListSchema = z.object({
  prompts: z.array(
    z.object({
      existingId: z.string().nullable().default(null),
      prompt: z.string().min(8),
      topic: z.string().default(""),
      keyword: z.string().default(""),
      stage: z.string().default(""),
    }),
  ),
});

const MappingSchema = z.object({
  mappings: z.array(
    z.object({
      id: z.string(),
      url: z.string().nullable().default(null),
      ticketNumber: z.number().int().nullable().default(null),
      score: z.number().min(0).max(100),
      action: z.enum(["covered", "update", "new"]),
      reason: z.string().default(""),
    }),
  ),
});

const PROMPTS_SYSTEM = `You research how people use AI assistants (ChatGPT, Gemini) to find products and answers.
Write prompts the way real people type them into ChatGPT or Gemini: full questions or requests, often with context
("I run a 20-person agency in India, what is the best..."). Cover the whole buyer journey: problem-aware questions,
"best X for Y" lists, comparisons and alternatives ("X vs Y", "alternatives to X"), how-to tasks the product helps with,
and pricing or trust questions. Each prompt must be one where this business could credibly be recommended or cited.
Do not write prompts that name this business. Do not invent product facts.`;

const MAPPING_SYSTEM = `You map AI assistant prompts to the website content that answers them.
For each prompt choose the single best existing page (by URL) or open ticket (by number), and score how well it answers
the prompt today: 80-100 = answers it well (action "covered"), 40-79 = related but weak or missing parts (action "update",
give the page URL), below 40 or nothing related = "new". Judge from the URL, title and page type. Be strict.`;

export function engineKeys(ctx: AgentContext) {
  const { config, secrets } = ctx;
  return {
    chatgpt: secrets.openaiKey || (config.llm.provider === "openai" ? secrets.llmApiKey : undefined),
    gemini: secrets.geminiKey || (config.llm.provider === "gemini" ? secrets.llmApiKey : undefined),
  };
}

function siteBrand(ctx: AgentContext) {
  return { name: ctx.site.name, domain: new URL(ctx.site.siteUrl).hostname.replace(/^www\./, "").toLowerCase() };
}

/** True when this job already hit a key or billing error for the engine: retrying the same call cannot succeed. */
async function hasFatalEngineError(db: AgentContext["db"], jobId: string, engine: "chatgpt" | "gemini") {
  const rows = await db
    .select({ error: schema.aiPromptChecks.error })
    .from(schema.aiPromptChecks)
    .where(and(eq(schema.aiPromptChecks.jobId, jobId), eq(schema.aiPromptChecks.engine, engine)));
  return rows.some((r) => {
    const kind = r.error ? classifyAiError(r.error)?.kind : undefined;
    return kind === "ai-key" || kind === "ai-billing";
  });
}

/** Runs one prompt in one assistant, saves the check and its usage. */
export async function checkPrompt(ctx: AgentContext, p: AiPrompt, engine: "chatgpt" | "gemini", jobId?: string, round?: string) {
  const keys = engineKeys(ctx);
  const v = ctx.config.aiVisibility;
  const key = keys[engine];
  if (!key) return null;
  if (!(await webSearchAllowed(ctx.db, ctx.site.ownerId))) {
    ctx.log(`Skipped ${engine}: AI checks with web search are off for this account's plan.`);
    return null;
  }
  let answer: AssistantAnswer;
  try {
    answer =
      engine === "chatgpt"
        ? await askChatGpt(key, v.chatgptModel, p.prompt, countryCode(ctx.config.market.locationName))
        : await askGemini(key, v.geminiModel, p.prompt);
  } catch (e) {
    await ctx.db.insert(schema.aiPromptChecks).values({ siteId: ctx.site.id, promptId: p.id, engine, error: (e as Error).message.slice(0, 500), jobId, round });
    ctx.log(`${engine} failed for "${p.prompt.slice(0, 60)}": ${(e as Error).message}`);
    const ai = classifyAiError((e as Error).message);
    if (ai) {
      await raiseAlert(ctx.db, { key: ai.kind, kind: ai.kind, severity: ai.severity, title: ai.title, detail: `${ctx.site.name} (${engine}): ${(e as Error).message}`, siteId: ctx.site.id }).catch((err) =>
        console.error("[alerts]", err),
      );
    }
    return null;
  }
  recordAiUsage(ctx.db, { siteId: ctx.site.id, jobId }, "ai_visibility", {
    provider: engine === "chatgpt" ? "openai" : "gemini",
    model: answer.model,
    inputTokens: answer.usage.inputTokens,
    outputTokens: answer.usage.outputTokens,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    durationMs: 0,
  });
  ctx.track("ai_search", engine, Math.max(1, answer.searches), p.prompt.slice(0, 80));
  const a = analyzeAnswer(answer, siteBrand(ctx), parseCompetitors(ctx.config.business.competitors));
  const [row] = await ctx.db
    .insert(schema.aiPromptChecks)
    .values({
      siteId: ctx.site.id,
      promptId: p.id,
      engine,
      model: answer.model,
      mentioned: a.mentioned,
      cited: a.cited,
      citedUrls: a.citedUrls,
      citedDomains: a.citedDomains.slice(0, 20),
      competitors: a.competitors,
      answerExcerpt: answer.text.slice(0, 1500),
      jobId,
      round,
    })
    .returning();
  return row;
}

/** Asks one prompt `runs` times in one assistant as one round. Returns the mention rate of the round. */
export async function checkPromptRound(ctx: AgentContext, p: AiPrompt, engine: "chatgpt" | "gemini", runs: number, jobId?: string): Promise<Round | null> {
  const round = randomUUID();
  const rows: AiPromptCheck[] = [];
  // Two runs at a time: enough to be quick, low enough for API rate limits.
  for (let i = 0; i < runs; i += 2) {
    const batch = await Promise.all(Array.from({ length: Math.min(2, runs - i) }, () => checkPrompt(ctx, p, engine, jobId, round)));
    rows.push(...batch.filter((r): r is AiPromptCheck => Boolean(r)));
  }
  if (!rows.length) return null;
  const all = await ctx.db.select().from(schema.aiPromptChecks).where(eq(schema.aiPromptChecks.round, round));
  return summarizeRound(all);
}

/** ChatGPT runs a web search on every answer, which costs more than the tokens. So ChatGPT gets at most CHATGPT_MAX_RUNS runs. */
export const CHATGPT_MAX_RUNS = 1;

export function engineRuns(engine: "chatgpt" | "gemini", runs: number) {
  return engine === "chatgpt" ? Math.min(runs, CHATGPT_MAX_RUNS) : runs;
}

export function runsPerPrompt(ctx: AgentContext) {
  return Math.min(10, Math.max(1, Math.round(ctx.config.aiVisibility.runsPerPrompt || 1)));
}

/** Creates a new-content or update ticket for a prompt gap. Reuses an open ticket with the same keyword. */
export async function ticketForPrompt(ctx: AgentContext, p: AiPrompt, reason: string): Promise<{ ticketId: string | null; number: number | null; created: boolean }> {
  const { db, site } = ctx;
  const keyword = p.keyword || p.prompt;
  const open = await db
    .select({ id: schema.tickets.id, number: schema.tickets.number, keyword: schema.tickets.keyword })
    .from(schema.tickets)
    .where(and(eq(schema.tickets.siteId, site.id), inArray(schema.tickets.status, [...OPEN_STATUSES])));
  const same = open.find((t) => normalizeKeyword(t.keyword) === normalizeKeyword(keyword));
  if (same) {
    await db.update(schema.aiPrompts).set({ gapTicketId: same.id, updatedAt: new Date() }).where(eq(schema.aiPrompts.id, p.id));
    return { ticketId: same.id, number: same.number, created: false };
  }
  const isUpdate = p.action === "update" && Boolean(p.mappedUrl);
  // Another ticket may already improve this same page under a different keyword: reuse it.
  const samePage = isUpdate ? await findOpenTicketForUrl(db, site.id, onSiteOrigin(site.siteUrl, p.mappedUrl)) : null;
  if (samePage) {
    await db.update(schema.aiPrompts).set({ gapTicketId: samePage.id, updatedAt: new Date() }).where(eq(schema.aiPrompts.id, p.id));
    return { ticketId: samePage.id, number: samePage.number, created: false };
  }
  // Phase 1: blog articles only. A prompt that would change a page is left without a ticket.
  if (!isBlogTicket(isUpdate ? "refresh" : "new_content", isUpdate ? onSiteOrigin(site.siteUrl, p.mappedUrl) : null)) return { ticketId: null, number: null, created: false };
  const number = await nextTicketNumber(db, site.id);
  const [t] = await db
    .insert(schema.tickets)
    .values({
      siteId: site.id,
      number,
      type: (isUpdate ? "refresh" : "new_content") as TicketType,
      source: "prompts",
      status: "todo",
      priority: (p.demand ?? 0) >= 100 ? 1 : 2,
      title: isUpdate ? `Answer "${p.prompt.slice(0, 70)}" on ${new URL(p.mappedUrl!).pathname}` : p.topic || p.prompt.slice(0, 90),
      keyword,
      intent: p.stage,
      targetUrl: isUpdate ? onSiteOrigin(site.siteUrl, p.mappedUrl) : null,
      evidence: {
        reason: `People ask AI assistants: "${p.prompt}". ${reason}`,
        aiPrompt: p.prompt,
        demand: p.demand,
        demandSource: p.demandSource,
        matchScore: p.matchScore,
        note: "Write so ChatGPT and Gemini can quote and cite this page: answer the prompt directly near the top, in plain words, with specific facts.",
      },
      brief: "",
    })
    .returning({ id: schema.tickets.id });
  await db.update(schema.aiPrompts).set({ gapTicketId: t.id, updatedAt: new Date() }).where(eq(schema.aiPrompts.id, p.id));
  return { ticketId: t.id, number, created: true };
}

/** Weekly: refresh prompts, estimate demand, map to content, check ChatGPT and Gemini, make gap tickets. */
export async function runPromptInsights(ctx: AgentContext, jobId?: string) {
  const { db, site, config } = ctx;
  const v = config.aiVisibility;
  const { plan, limits } = await siteLimits(db, site.id);
  const count = Math.min(limits.prompts, Math.min(50, Math.max(5, v.promptCount)));

  // 1. Search Console queries show how people already find the site.
  let gscRows: Awaited<ReturnType<typeof gscQuery>> = [];
  if (hasGsc(ctx)) {
    ctx.track("search_console", "google", 1, "queries for prompts");
    gscRows = await gscQuery(googleCredential(ctx.secrets)!, config.gsc.property, {
      startDate: isoDate(31),
      endDate: isoDate(3),
      dimensions: ["query"],
      rowLimit: 1000,
    }).catch(() => []);
  }

  // The competitors from the business profile: buyers compare with them, so their comparison questions are prompts too.
  const rivals = parseCompetitors(config.business.competitors);

  // 2. Refresh the prompt list. Good existing prompts stay so their history is kept.
  const existing = await db.select().from(schema.aiPrompts).where(and(eq(schema.aiPrompts.siteId, site.id), eq(schema.aiPrompts.active, true)));
  const manual = existing.filter((p) => p.source === "manual");
  const auto = existing.filter((p) => p.source === "ai");
  ctx.log(`Refreshing AI prompts (${auto.length} existing, target ${count})`);
  const list = await ctx.llm("research").json(
    {
      system: PROMPTS_SYSTEM,
      prompt: [
        await businessBrief(ctx, ["business", "research"]),
        gscRows.length
          ? `# Search Console queries (what people search on Google, top by impressions)\n${gscRows
              .slice(0, 120)
              .map((r) => `${r.keys[0]} | ${r.impressions}`)
              .join("\n")}`
          : "",
        rivals.length
          ? `# Competitors (${rivals.map((c) => c.name || c.domain).join(", ")})\nAbout a third of the prompts should be what buyers type when they compare with or look for an alternative to these brands, for example "alternatives to X" or "X vs Y for a small team". Phrase them the way the buyer would, and do not claim anything about the competitors that the business facts do not support.`
          : "",
        `# Current prompts (keep the good ones by returning their existingId)\n${auto.map((p) => `${p.id} | ${p.prompt}`).join("\n") || "(none)"}`,
        manual.length ? `# Prompts the team added (already tracked, do not repeat)\n${manual.map((p) => `- ${p.prompt}`).join("\n")}` : "",
        `Return exactly ${count} prompts as JSON: {"prompts": [{"existingId": id or null, "prompt": "...", "topic": "short topic", "keyword": "the Google search keyword with the same need", "stage": "problem|solution|comparison|purchase|how-to"}]}`,
      ]
        .filter(Boolean)
        .join("\n\n"),
      maxTokens: 24000,
      effort: "medium",
    },
    PromptListSchema,
  );
  // The model may return more than asked; keep exactly `count` (existing prompts first, so history stays).
  list.prompts = [...list.prompts.filter((p) => p.existingId), ...list.prompts.filter((p) => !p.existingId)].slice(0, count);
  const keepIds = new Set(list.prompts.map((p) => p.existingId).filter((x): x is string => Boolean(x)));
  const drop = auto.filter((p) => !keepIds.has(p.id)).map((p) => p.id);
  if (drop.length) await db.update(schema.aiPrompts).set({ active: false, updatedAt: new Date() }).where(inArray(schema.aiPrompts.id, drop));
  const added = list.prompts.filter((p) => !p.existingId || !auto.some((a) => a.id === p.existingId));
  if (added.length) {
    await db.insert(schema.aiPrompts).values(
      added.map((p) => ({ siteId: site.id, prompt: p.prompt.trim(), topic: p.topic, keyword: p.keyword.toLowerCase().trim(), stage: p.stage })),
    );
  }
  let prompts = await db
    .select()
    .from(schema.aiPrompts)
    .where(and(eq(schema.aiPrompts.siteId, site.id), eq(schema.aiPrompts.active, true)))
    .orderBy(asc(schema.aiPrompts.createdAt));
  ctx.log(`Prompts: ${prompts.length} active (${added.length} new, ${drop.length} retired)`);

  // 3. Demand estimate: Google volume when DataForSEO is connected, else Search Console impressions.
  let volumes = new Map<string, number>();
  if (hasDataForSeo(ctx) && config.keywords.dataforseo) {
    try {
      volumes = await searchVolume({ login: ctx.secrets.dataforseoLogin!, password: ctx.secrets.dataforseoPassword! }, prompts.map((p) => p.keyword), config.market);
      ctx.track("keywords", "dataforseo", 1, "search volume for prompt keywords");
    } catch (e) {
      ctx.log(`Search volume failed: ${(e as Error).message}`);
    }
  }
  for (const p of prompts) {
    const kw = p.keyword.toLowerCase();
    let demand: number | null = null;
    let demandSource = "";
    if (volumes.has(kw)) {
      demand = volumes.get(kw)!;
      demandSource = "Google monthly searches";
    } else if (gscRows.length && kw) {
      const words = kw.split(/\s+/).filter((w) => w.length > 2);
      const imp = gscRows.filter((r) => words.every((w) => r.keys[0].includes(w))).reduce((n, r) => n + r.impressions, 0);
      if (imp > 0) {
        demand = Math.round(imp);
        demandSource = "Search Console impressions (28 days)";
      }
    }
    await db.update(schema.aiPrompts).set({ demand, demandSource }).where(eq(schema.aiPrompts.id, p.id));
  }

  // 4. Map each prompt to the page or ticket that answers it best.
  const pages = await db
    .select()
    .from(schema.pages)
    .where(eq(schema.pages.siteId, site.id))
    .orderBy(desc(schema.pages.conversions), desc(schema.pages.clicks))
    .limit(120);
  const tickets = await db
    .select({ number: schema.tickets.number, id: schema.tickets.id, title: schema.tickets.title, keyword: schema.tickets.keyword, status: schema.tickets.status })
    .from(schema.tickets)
    .where(and(eq(schema.tickets.siteId, site.id), inArray(schema.tickets.status, [...OPEN_STATUSES, "published"])));
  ctx.log("Mapping prompts to pages and tickets");
  // Only prompts without a mapping yet are sent. Mapped prompts keep their mapping (saves AI usage every week).
  const toMap = prompts.filter((p) => !p.action);
  const mapping = toMap.length === 0 ? { mappings: [] as { id: string; url: string | null; ticketNumber: number | null; score: number; action: "covered" | "update" | "new"; reason: string }[] } : await ctx.llm("mapping").batchJson("mapping", 
    {
      system: MAPPING_SYSTEM,
      prompt: [
        `# Site: ${site.siteUrl}`,
        `# Pages: url | title | type | clicks | conversions\n${pages.map((p) => `${p.url} | ${p.title} | ${p.pageType} | ${p.clicks} | ${p.conversions}`).join("\n") || "(no pages in the inventory yet)"}`,
        `# Tickets: number | status | title | keyword\n${tickets.map((t) => `#${t.number} | ${t.status} | ${t.title} | ${t.keyword}`).join("\n") || "(none)"}`,
        `# Prompts: id | prompt\n${toMap.map((p) => `${p.id} | ${p.prompt}`).join("\n")}`,
        `Return JSON: {"mappings": [{"id": prompt id, "url": best page URL or null, "ticketNumber": ticket number or null, "score": 0-100, "action": "covered|update|new", "reason": "one short sentence"}]}`,
      ].join("\n\n"),
      maxTokens: 16000,
      effort: "low",
    },
    MappingSchema,
    batchStore(ctx),
  );
  for (const m of mapping.mappings) {
    const ticket = m.ticketNumber != null ? tickets.find((t) => t.number === m.ticketNumber) : undefined;
    await db
      .update(schema.aiPrompts)
      .set({ mappedUrl: onSiteOrigin(site.siteUrl, m.url), mappedTicketId: ticket?.id ?? null, matchScore: Math.round(m.score), action: m.action, matchReason: m.reason, updatedAt: new Date() })
      .where(and(eq(schema.aiPrompts.id, m.id), eq(schema.aiPrompts.siteId, site.id)));
  }
  prompts = await db.select().from(schema.aiPrompts).where(and(eq(schema.aiPrompts.siteId, site.id), eq(schema.aiPrompts.active, true)));

  // 5. Ask ChatGPT and Gemini, like a real user would.
  const keys = engineKeys(ctx);
  const engines = (["chatgpt", "gemini"] as const).filter((e) => v.engines[e] && keys[e] && PLAN_ENGINES[plan].includes(e));
  // Each prompt is asked several times per engine; "visible" = named or cited in at least VISIBLE_RATE of the runs.
  const runs = Math.min(runsPerPrompt(ctx), limits.runsPerPrompt);
  // Each prompt checked costs credits. When the balance runs out, the remaining prompts wait for the next top-up or renewal.
  let checkable = prompts;
  if (engines.length) {
    checkable = [];
    for (const p of prompts) {
      if (!(await spendSiteCredits(db, site.id, CREDIT_COST.promptCheck, `Prompt check: ${p.prompt}`.slice(0, 120)))) {
        ctx.log(`Out of credits: checked ${checkable.length} of ${prompts.length} prompts. ${await explainShortfall(db, site.id, CREDIT_COST.promptCheck)}`);
        break;
      }
      checkable.push(p);
    }
  }
  const visible = new Map<string, number>();
  const rounds: Round[] = [];
  if (engines.length) {
    ctx.log(
      `Asking ${engines.join(" and ")} ${checkable.length} prompts, ${engines.map((e) => `${e} ${engineRuns(e, runs)} run${engineRuns(e, runs) === 1 ? "" : "s"}`).join(", ")} each`,
    );
    const work = checkable.flatMap((p) => engines.map((e) => ({ p, e })));
    // An engine whose key is rejected or whose account is out of credit fails every call the same way,
    // so stop sending it for the rest of this job instead of failing each remaining prompt.
    const halted = new Set<string>();
    for (let i = 0; i < work.length; i += 3) {
      const batch = work.slice(i, i + 3).filter(({ e }) => !halted.has(e));
      const done = await Promise.all(batch.map(({ p, e }) => checkPromptRound(ctx, p, e, engineRuns(e, runs), jobId)));
      for (const r of done) {
        if (!r) continue;
        rounds.push(r);
        if (r.rate >= VISIBLE_RATE) visible.set(r.promptId, (visible.get(r.promptId) ?? 0) + 1);
      }
      for (const e of engines) {
        if (halted.has(e) || !jobId || !(await hasFatalEngineError(ctx.db, jobId, e))) continue;
        halted.add(e);
        ctx.log(`Stopped ${e}: the provider rejected the API key or the account has no credit. Remaining ${e} checks are skipped.`);
      }
    }
    await db.update(schema.aiPrompts).set({ lastCheckedAt: new Date() }).where(inArray(schema.aiPrompts.id, checkable.map((p) => p.id)));
  } else {
    ctx.log("No ChatGPT or Gemini key, or both are off. Listing and mapping prompts only.");
  }

  // 6. Gap tickets: prompts with no good content, where the site is not visible, highest demand first.
  const gaps = prompts
    .filter((p) => (p.action === "new" || p.action === "update") && !p.gapTicketId && !p.mappedTicketId)
    .filter((p) => checkable.some((c) => c.id === p.id))
    .filter((p) => !engines.length || !visible.has(p.id))
    .sort((a, b) => (b.demand ?? 0) - (a.demand ?? 0) || (a.matchScore ?? 0) - (b.matchScore ?? 0));
  const made: number[] = [];
  for (const p of gaps.slice(0, Math.max(0, v.maxTicketsPerRun))) {
    const r = await ticketForPrompt(ctx, p, p.matchReason);
    if (r.created && r.number !== null) made.push(r.number);
  }

  // 7. Report.
  const checked = engines.length ? prompts.length : 0;
  const visibleCount = visible.size;
  const engineRates = engines.map((e) => {
    const list = rounds.filter((r) => r.engine === e);
    const total = list.reduce((n, r) => n + r.runs, 0);
    const named = list.reduce((n, r) => n + r.visible, 0);
    return { engine: e, runs: total, rate: total ? Math.round((named / total) * 100) : 0 };
  });
  const summary = [
    `${prompts.length} AI prompts tracked (${added.length} new).`,
    engines.length
      ? `Visible (named or cited in at least ${Math.round(VISIBLE_RATE * 100)}% of the runs) in ${engines.join("/")} for ${visibleCount} of ${checked} prompts. Mention rate: ${engineRates
          .map((r) => `${r.engine} ${r.rate}% of ${r.runs} runs`)
          .join(", ")}.`
      : "AI assistant checks are off or have no key.",
    `${prompts.filter((p) => p.action === "covered").length} covered, ${prompts.filter((p) => p.action === "update").length} need an update, ${prompts.filter((p) => p.action === "new").length} need new content.`,
    `Created tickets: ${made.map((n) => `#${n}`).join(", ") || "none"}`,
  ].join("\n");
  await db.insert(schema.reports).values({ siteId: site.id, kind: "prompts", summary, data: { created: made, engines, runsPerPrompt: runs, mentionRates: engineRates } });
  await db.update(schema.sites).set({ lastPromptsAt: new Date() }).where(eq(schema.sites.id, site.id));
  ctx.log(summary);
  return { prompts: prompts.length, created: made };
}
