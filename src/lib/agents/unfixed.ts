import type { QaReport } from "@/db/schema";
import { productNumberViolations } from "@/lib/qa/checks";

/**
 * When the writer has used all its automatic tries and the draft still fails, say in plain words what is left, why the writer
 * could not do it, and what the owner can do. One line per item: "What QA wants. Why it is still open. What you can do."
 */
export type UnfixedContext = {
  /** The title is locked (by the brief or an earlier QA report), so the app restores it after every rewrite. */
  titleLocked: boolean;
  /** Screenshots can be captured on this server. */
  screenshots: boolean;
  approvedFacts: string;
};

const PERSON_ONLY = /\b(upload|library image|product screenshot from your library)\b/i;

function shorten(t: string, n = 230) {
  const one = t.replace(/\s+/g, " ").trim();
  return one.length > n ? `${one.slice(0, n - 1).trimEnd()}…` : one;
}

export function explainOne(fix: string, c: UnfixedContext): { why: string; action: string } {
  if (/\bmeta title\b|\btitle field\b|\bh1\b/i.test(fix) && c.titleLocked) {
    return {
      why: "This page's title is locked by the brief or the live page, so the app puts the locked title back after every rewrite.",
      action: "Change the brief so it allows the new title, or open Edit draft and set the title yourself.",
    };
  }
  if (/\bscreenshot\b/i.test(fix) && !c.screenshots) {
    return {
      why: "Screenshots are off or not set up, so the writer cannot add one.",
      action: "Set up screenshots (see the Screenshots help page), or upload a product screenshot under Content > Images and click Rewrite.",
    };
  }
  if (c.approvedFacts.trim() && productNumberViolations(fix, c.approvedFacts).length > 0) {
    return {
      why: "It needs a number or price that is not in your approved product facts, and the writer is not allowed to use a number it cannot back.",
      action: "Add the figure to Settings > Business > Approved product facts, then click Rewrite the article.",
    };
  }
  if (PERSON_ONLY.test(fix)) {
    return { why: "Only a person can pick or upload this image.", action: "Upload it under Content > Images, then click Rewrite the article." };
  }
  return {
    why: "The writer changed the draft, but the reviewer still did not accept the change.",
    action: "Click Rewrite the article once more, or open Edit draft and fix it by hand. If it keeps coming back, add a rule with Teach the app.",
  };
}

/** Lines for the owner: one per open item. Empty when the report lists nothing the writer could act on. */
export function explainUnfixed(qa: Pick<QaReport, "requiredFixes" | "criticalFails" | "checks">, c: UnfixedContext, max = 5): string[] {
  const failedChecks = qa.checks.filter((k) => !k.passed && k.critical).map((k) => `${k.label}: ${k.detail}`);
  const seen = new Set<string>();
  const items = [...qa.criticalFails, ...qa.requiredFixes, ...failedChecks].filter((t) => {
    const key = t.slice(0, 50).toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const lines = items.slice(0, max).map((t) => {
    const { why, action } = explainOne(t, c);
    return `${shorten(t)} Why it is still open: ${why} What you can do: ${action}`;
  });
  if (items.length > max) lines.push(`And ${items.length - max} more. Open the quality report to see them.`);
  return lines;
}
