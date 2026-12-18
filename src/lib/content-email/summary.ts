import type { AiPrompt, AiPromptCheck } from "@/db/schema";
import { latestRounds, VISIBLE_RATE } from "@/lib/prompt-rounds";

// Plain numbers for the content emails. No database calls here, so the rules can be tested on their own.
// Definitions match the glossary: a run "names or cites" the brand when it is mentioned or cited; the mention rate is
// those runs divided by all runs that returned an answer.

const WEEK_MS = 7 * 86_400_000;
const TOP_PROMPTS = 5;
const TOP_COMPETITORS = 3;

export type AiPromptLine = { id: string; prompt: string; demand: number; showing: boolean; runs: number; visible: number };

export type AiSiteSummary = {
  /** Runs that returned an answer this week and last week. */
  runs: number;
  visible: number;
  /** Share of this week's runs that named or cited the brand. Null when there were no runs. */
  rate: number | null;
  prevRuns: number;
  prevRate: number | null;
  /** Rivals named most often this week, as a share of this week's runs. */
  competitors: { name: string; share: number }[];
  /** The prompts with the most demand that were checked this week. */
  prompts: AiPromptLine[];
};

const DAY_MS = 86_400_000;

function ratio(part: number, whole: number) {
  return whole > 0 ? part / whole : null;
}

/** One site's AI answers for the last two weeks, split into this week and last week. */
export function summarizeAiAnswers(checks: AiPromptCheck[], prompts: AiPrompt[], now: Date): AiSiteSummary {
  const start = now.getTime() - WEEK_MS;
  const from = now.getTime() - 2 * WEEK_MS;
  const cur = checks.filter((c) => new Date(c.createdAt).getTime() >= start);
  const prev = checks.filter((c) => {
    const t = new Date(c.createdAt).getTime();
    return t >= from && t < start;
  });

  const okCur = cur.filter((c) => !c.error);
  const okPrev = prev.filter((c) => !c.error);
  const visibleOf = (list: AiPromptCheck[]) => list.filter((c) => c.mentioned || c.cited).length;

  const rivals = new Map<string, number>();
  for (const c of okCur) for (const n of new Set(c.competitors)) rivals.set(n, (rivals.get(n) ?? 0) + 1);
  const competitors = [...rivals]
    .map(([name, n]) => ({ name, share: n / okCur.length }))
    .sort((a, b) => b.share - a.share)
    .slice(0, TOP_COMPETITORS);

  const byPrompt = new Map<string, AiPromptCheck[]>();
  for (const c of cur) byPrompt.set(c.promptId, [...(byPrompt.get(c.promptId) ?? []), c]);
  const lines: AiPromptLine[] = [];
  for (const p of prompts) {
    const mine = byPrompt.get(p.id);
    if (!mine) continue;
    const rounds = latestRounds(mine);
    const showing = [...rounds.values()].some((r) => r.runs > 0 && r.rate >= VISIBLE_RATE);
    const ok = mine.filter((c) => !c.error);
    lines.push({ id: p.id, prompt: p.prompt, demand: p.demand ?? 0, showing, runs: ok.length, visible: visibleOf(ok) });
  }
  lines.sort((a, b) => b.demand - a.demand || a.prompt.localeCompare(b.prompt));

  return {
    runs: okCur.length,
    visible: visibleOf(okCur),
    rate: ratio(visibleOf(okCur), okCur.length),
    prevRuns: okPrev.length,
    prevRate: ratio(visibleOf(okPrev), okPrev.length),
    competitors,
    prompts: lines.slice(0, TOP_PROMPTS),
  };
}

/** Search Console clicks per page for the last 7 days and the 7 before, ending on lastDay (YYYY-MM-DD). */
export function clickWeeks(rows: { page: string; date: string; clicks: number }[], lastDay: string) {
  const shift = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
  const curStart = shift(lastDay, -6);
  const prevStart = shift(lastDay, -13);
  const prevEnd = shift(lastDay, -7);
  const cur = new Map<string, number>();
  const prev = new Map<string, number>();
  for (const r of rows) {
    if (r.date >= curStart && r.date <= lastDay) cur.set(r.page, (cur.get(r.page) ?? 0) + r.clicks);
    else if (r.date >= prevStart && r.date <= prevEnd) prev.set(r.page, (prev.get(r.page) ?? 0) + r.clicks);
  }
  return { cur, prev };
}

/** "up 12%", "down 3%", "flat", or null when there is nothing to compare. */
export function changeWords(now: number, before: number | null): string | null {
  if (before == null || before === 0) return null;
  const p = Math.round(((now - before) / before) * 100);
  if (p === 0) return "flat on last week";
  return `${p > 0 ? "up" : "down"} ${Math.abs(p)}% on last week`;
}

/** "42%" from a rate between 0 and 1, or "no runs yet" when there is no rate. */
export function percent(rate: number | null) {
  return rate == null ? "no runs yet" : `${Math.round(rate * 100)}%`;
}
