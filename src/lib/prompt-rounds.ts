import type { AiPromptCheck } from "@/db/schema";

/** A round counts as "visible" when the site is named or cited in at least this share of its runs. */
export const VISIBLE_RATE = 0.5;

export type Round = {
  promptId: string;
  engine: AiPromptCheck["engine"];
  /** Runs that returned an answer (errors left out). */
  runs: number;
  errors: number;
  /** Runs that named or cited the site. */
  visible: number;
  cited: number;
  /** visible / runs, 0 when no run returned an answer. */
  rate: number;
  /** Runs that named each competitor. */
  competitors: Record<string, number>;
  citedDomains: Record<string, number>;
  /** Newest answered run, to show the answer and model. */
  sample: AiPromptCheck | undefined;
  /** Newest error message when every run failed. */
  error: string | null;
  createdAt: Date;
};

const roundKey = (c: AiPromptCheck) => c.round ?? c.id;

/** Summarizes one round of runs (all checks share promptId, engine and round). */
export function summarizeRound(checks: AiPromptCheck[]): Round {
  const ok = checks.filter((c) => !c.error);
  const newest = [...checks].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  const competitors: Record<string, number> = {};
  const citedDomains: Record<string, number> = {};
  for (const c of ok) {
    for (const n of new Set(c.competitors)) competitors[n] = (competitors[n] ?? 0) + 1;
    for (const d of new Set(c.citedDomains)) citedDomains[d] = (citedDomains[d] ?? 0) + 1;
  }
  const visible = ok.filter((c) => c.mentioned || c.cited).length;
  return {
    promptId: checks[0].promptId,
    engine: checks[0].engine,
    runs: ok.length,
    errors: checks.length - ok.length,
    visible,
    cited: ok.filter((c) => c.cited).length,
    rate: ok.length ? visible / ok.length : 0,
    competitors,
    citedDomains,
    sample: newest.find((c) => !c.error),
    error: ok.length ? null : (newest[0]?.error ?? null),
    createdAt: new Date(newest[0].createdAt),
  };
}

/** Latest round per prompt and engine, keyed "promptId:engine". Old checks without a round count as a round of one. */
export function latestRounds(checks: AiPromptCheck[]): Map<string, Round> {
  const groups = new Map<string, AiPromptCheck[]>();
  for (const c of checks) {
    const k = `${c.promptId}:${c.engine}:${roundKey(c)}`;
    groups.set(k, [...(groups.get(k) ?? []), c]);
  }
  const out = new Map<string, Round>();
  for (const list of groups.values()) {
    const r = summarizeRound(list);
    const k = `${r.promptId}:${r.engine}`;
    const prev = out.get(k);
    if (!prev || r.createdAt > prev.createdAt) out.set(k, r);
  }
  return out;
}
