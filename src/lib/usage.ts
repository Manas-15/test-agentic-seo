import "server-only";
import type { Db } from "@/db";
import { schema } from "@/db";
import type { UsageKind } from "@/db/schema";
import type { LlmUsage } from "./llm";

export type UsageScope = { siteId: string; jobId?: string | null; ticketId?: string | null };

/** Saves one AI call's token usage. Never throws: usage must not break a job. */
export function recordAiUsage(db: Db, scope: UsageScope, task: string, u: LlmUsage) {
  void db
    .insert(schema.usageEvents)
    .values({
      siteId: scope.siteId,
      jobId: scope.jobId ?? null,
      ticketId: scope.ticketId ?? null,
      kind: "ai",
      task,
      provider: u.provider,
      model: u.model,
      inputTokens: u.inputTokens,
      outputTokens: u.outputTokens,
      cacheReadTokens: u.cacheReadTokens,
      cacheWriteTokens: u.cacheWriteTokens,
      units: 1,
      detail: `${(u.durationMs / 1000).toFixed(1)} s`,
    })
    .catch((e) => console.error("[usage] could not save AI usage", e));
}

/** Saves a batch of external calls (searches, keyword lookups, screenshots, analytics reads). */
export function recordCalls(db: Db, scope: UsageScope, kind: Exclude<UsageKind, "ai">, task: string, provider: string, units: number, detail = "") {
  if (units <= 0) return;
  void db
    .insert(schema.usageEvents)
    .values({ siteId: scope.siteId, jobId: scope.jobId ?? null, ticketId: scope.ticketId ?? null, kind, task, provider, units, detail: detail.slice(0, 300) })
    .catch((e) => console.error("[usage] could not save call usage", e));
}

export const TASK_LABEL: Record<string, string> = {
  research: "Keyword research",
  audit: "Audit",
  brief: "Brief",
  writer: "Writer",
  qa: "QA",
  main: "Other",
  settings_ai_fill: "Settings: AI fill-in",
  notes_summary: "Review notes summary",
  connection_test: "Connection test",
  inventory: "Inventory",
  conversions: "Conversions",
  gsc_daily: "Search Console daily pull",
  ai_prompts: "AI prompts: list and mapping",
  mapping: "Prompt mapping",
  ai_visibility: "AI prompts: ChatGPT/Gemini answers",
  fact_check: "Fact check against website",
};

export const KIND_LABEL: Record<string, string> = {
  serp: "Search results (SERP)",
  keywords: "Keyword lookups",
  screenshot: "Screenshots",
  analytics: "Analytics reads",
  search_console: "Search Console reads",
  ai_search: "AI assistant web searches",
};

export function fmtTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${Math.round(n / 1000)}k`;
  if (n >= 1_000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}
