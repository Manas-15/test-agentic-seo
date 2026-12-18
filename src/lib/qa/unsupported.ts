import { productNumberViolations } from "./checks";

// Removes sentences that make claims the approved facts do not support. Used on the last automatic rewrite, so the article
// is cleaned in code instead of relying only on the writer to reword. Headings, tables and image lines are never changed.

const PERCENT = /\d+(?:\.\d+)?%/g;
const SELF_REFERENCE = /\b(agenticseo|we|our|us)\b/i;

/** Text QA quoted in its findings, in single or double quotes. Short quotes are ignored, they are too general to match. */
export function quotedFindings(findings: string[]): string[] {
  const out = new Set<string>();
  for (const f of findings) {
    for (const m of f.matchAll(/[‘'"“]([^'"“”’]{8,200})[’'"”]/g)) out.add(m[1].trim());
  }
  return [...out];
}

export function sentencesOf(line: string): string[] {
  return line.split(/(?<=[.!?])\s+(?=[A-Z0-9"“(])/);
}

/** True when the sentence makes a claim that the facts do not support. */
export function isUnsupported(sentence: string, approvedFacts: string, quotes: string[], keep: string[] = []): boolean {
  const lower = sentence.toLowerCase();
  // A sentence a required fix asked the writer to add is never cut: removing it would undo the fix.
  if (keep.some((k) => lower.includes(k.toLowerCase()))) return false;
  if (quotes.some((q) => lower.includes(q.toLowerCase()))) return true;
  if (approvedFacts.trim() && productNumberViolations(sentence, approvedFacts).length > 0) return true;
  if (approvedFacts.trim() && SELF_REFERENCE.test(sentence)) {
    const facts = approvedFacts.toLowerCase();
    const percents = sentence.match(PERCENT) ?? [];
    if (percents.some((p) => !facts.includes(p.toLowerCase()))) return true;
  }
  return false;
}

/** Removes unsupported sentences from the body. Returns the new body and the sentences removed. */
export function removeUnsupportedSentences(markdown: string, approvedFacts: string, quotes: string[], keep: string[] = []): { text: string; removed: string[] } {
  const removed: string[] = [];
  const lines = markdown.split("\n").map((line) => {
    if (!line.trim() || /^\s*(#|\||!|<)/.test(line)) return line;
    const kept: string[] = [];
    for (const s of sentencesOf(line)) {
      if (isUnsupported(s, approvedFacts, quotes, keep)) removed.push(s.trim());
      else kept.push(s);
    }
    return kept.join(" ");
  });
  const text = lines.filter((l, i) => l.trim() || lines[i - 1]?.trim()).join("\n");
  return { text, removed };
}
