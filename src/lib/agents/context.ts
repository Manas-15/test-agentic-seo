import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db";
import { schema } from "@/db";
import type { Site, UsageKind } from "@/db/schema";
import { fmtTokens, recordAiUsage, recordCalls } from "@/lib/usage";
import { decryptSecrets } from "@/lib/crypto";
import { createLlm, type Llm } from "@/lib/llm";
import { throwIfStopped } from "@/lib/jobs/stop";
import { withDefaults, type LlmTask, type SiteConfig, type SiteSecrets } from "@/lib/site-config";
import { glossaryText } from "@/lib/glossary";

export type AgentContext = {
  db: Db;
  site: Site;
  config: SiteConfig;
  secrets: SiteSecrets;
  /** The job running this agent (saves batch progress on it). */
  jobId?: string;
  /** The AI client; pass the job so it can use that job's model. */
  llm: (task?: LlmTask) => Llm;
  log: (msg: string) => void;
  /** Records external calls (searches, keyword lookups, screenshots, analytics) for usage reporting. */
  track: (kind: Exclude<UsageKind, "ai">, provider: string, units: number, detail?: string) => void;
};

export type ContextMeta = {
  jobId?: string;
  jobType?: string;
  ticketId?: string;
  /** Aborted when the user stops the job. The agent stops at its next log line, tracked call or AI call. */
  signal?: AbortSignal;
};

export function buildContext(db: Db, site: Site, log: (msg: string) => void, meta: ContextMeta = {}): AgentContext {
  const config = withDefaults(site.config);
  const secrets = decryptSecrets(site.secrets);
  const clients = new Map<string, Llm>();
  const scope = { siteId: site.id, jobId: meta.jobId, ticketId: meta.ticketId };
  // The audit job uses the research model; label its usage "audit".
  const label = (task?: LlmTask) =>
    meta.jobType === "prompts" ? "ai_prompts" : meta.jobType === "audit" && task === "research" ? "audit" : (task ?? "main");
  return {
    db,
    site,
    config,
    secrets,
    jobId: meta.jobId,
    llm: (task?: LlmTask) => {
      const key = task ?? "main";
      let client = clients.get(key);
      if (!client) {
        client = createLlm(config, secrets, task, (u) => {
          recordAiUsage(db, scope, label(task), u);
          log(`AI usage (${label(task)}, ${u.model}): ${fmtTokens(u.inputTokens)} in, ${fmtTokens(u.outputTokens)} out${u.cacheReadTokens ? `, ${fmtTokens(u.cacheReadTokens)} cached` : ""}`);
        }, meta.signal);
        clients.set(key, client);
      }
      return client;
    },
    log: (msg) => {
      log(msg);
      throwIfStopped(meta.signal);
    },
    track: (kind, provider, units, detail) => {
      recordCalls(db, scope, kind, meta.jobType ?? "", provider, units, detail);
      throwIfStopped(meta.signal);
    },
  };
}

export const OPEN_STATUSES = ["backlog", "todo", "writing", "qa", "rewrite", "ready", "publishing", "needs_human"] as const;

/** An open ticket that already targets this page, if any. One page gets one open ticket, whoever found the opportunity. */
export async function findOpenTicketForUrl(db: Db, siteId: string, url: string | null | undefined) {
  if (!url) return null;
  const want = url.replace(/\/+$/, "");
  const open = await db
    .select({ id: schema.tickets.id, number: schema.tickets.number, targetUrl: schema.tickets.targetUrl })
    .from(schema.tickets)
    .where(and(eq(schema.tickets.siteId, siteId), inArray(schema.tickets.status, [...OPEN_STATUSES])));
  return open.find((t) => t.targetUrl && t.targetUrl.replace(/\/+$/, "") === want) ?? null;
}

export function splitList(s: string): string[] {
  return s
    .split(/[\n,]+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

export function ctaUrls(config: SiteConfig): string[] {
  return [...config.ctas.map((c) => c.url), ...config.conversionUrls].filter(Boolean);
}

/** The business profile, CTAs, team learnings and top converting pages, as prompt text. */
export async function businessBrief(ctx: AgentContext, scopes: ("business" | "writing" | "research" | "qa")[]): Promise<string> {
  const b = ctx.config.business;
  const learnings = await ctx.db
    .select()
    .from(schema.learnings)
    .where(and(eq(schema.learnings.siteId, ctx.site.id), eq(schema.learnings.active, true), inArray(schema.learnings.scope, scopes)))
    .orderBy(desc(schema.learnings.createdAt))
    .limit(60);
  const converting = await ctx.db
    .select({ path: schema.pages.path, title: schema.pages.title, conversions: schema.pages.conversions, pageviews: schema.pages.pageviews })
    .from(schema.pages)
    .where(eq(schema.pages.siteId, ctx.site.id))
    .orderBy(desc(schema.pages.conversions))
    .limit(15);

  const lines = [
    `# Business: ${ctx.site.name} (${ctx.site.siteUrl})`,
    `Market: ${ctx.config.market.locationName}, language ${ctx.config.market.languageCode}`,
    `Today's date: ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}`,
    b.description && `## What the business does\n${b.description}`,
    b.audience && `## Ideal customers\n${b.audience}`,
    b.products && `## Products and services\n${b.products}`,
    `## Approved product facts (signed off by the business; current, overrides anything a brief says about facts; the ONLY specific facts you may state)\n${b.productFacts || "(none given: do not state specific product facts, prices or features)"}`,
    b.prohibitedClaims && `## Prohibited claims\n${b.prohibitedClaims}`,
    b.voice && `## Brand voice\n${b.voice}`,
    b.bannedPhrases && `## Banned words and phrases\n${b.bannedPhrases}`,
    b.competitors && `## Competitors\n${b.competitors}`,
    ctx.config.ctas.length &&
      `## Calls to action (use these exact URLs)\n${ctx.config.ctas.map((c) => `- ${c.label}: ${c.url}`).join("\n")}`,
    ctx.config.conversionUrls.length && `## Conversion pages\n${ctx.config.conversionUrls.map((u) => `- ${u}`).join("\n")}`,
    converting.some((c) => c.conversions > 0) &&
      `## Pages that bring conversions (last 30 days, from analytics)\n${converting
        .filter((c) => c.conversions > 0)
        .map((c) => `- ${c.path} ${c.title ? `(${c.title})` : ""}: ${c.conversions} converting sessions, ${c.pageviews} views`)
        .join("\n")}`,
    learnings.length &&
      `## Lessons from the team (follow these, newest first)\n${learnings.map((l) => `- [${l.scope}] ${l.content}`).join("\n")}`,
    (scopes.includes("writing") || scopes.includes("qa")) && glossaryText(),
  ];
  return lines.filter(Boolean).join("\n\n");
}

export async function nextTicketNumber(db: Db, siteId: string): Promise<number> {
  const [row] = await db
    .select({ n: schema.tickets.number })
    .from(schema.tickets)
    .where(eq(schema.tickets.siteId, siteId))
    .orderBy(desc(schema.tickets.number))
    .limit(1);
  return (row?.n ?? 0) + 1;
}
