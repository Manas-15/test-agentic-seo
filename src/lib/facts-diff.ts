// Decides what to do with a new list of approved product facts that the AI wrote from the live website.
// Pure code (no database, no AI), so the safety rules can be tested.

export const FACTS_MAX_CHARS = 20000;

export const factLines = (t: string) =>
  t
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

/** The AI's list, cleaned: no bullets, no bold marks, no more than the settings field allows. */
export function cleanFacts(raw: string): string {
  return raw.trim().replace(/^[-*]\s+/gm, "").replace(/\*\*/g, "").slice(0, FACTS_MAX_CHARS);
}

export type FactsDecision = {
  /** empty: the AI returned nothing. shrunk: much shorter than the current list, so not trusted. same: nothing to change. changed: save it. */
  kind: "empty" | "shrunk" | "same" | "changed";
  facts: string;
  /** Lines that were in the current facts and are not in the new ones. */
  removed: string[];
  /** Lines that are new. */
  added: string[];
};

export function decideFactsUpdate(before: string, proposed: string): FactsDecision {
  const facts = cleanFacts(proposed);
  const was = factLines(before);
  const now = factLines(facts);
  if (!now.length) return { kind: "empty", facts, removed: [], added: [] };
  // A list less than half as long as the current one usually means the AI dropped facts the pages do not mention.
  if (was.length && now.length < Math.ceil(was.length / 2)) return { kind: "shrunk", facts, removed: [], added: [] };
  if (facts.trim() === before.trim()) return { kind: "same", facts, removed: [], added: [] };
  const nowSet = new Set(now);
  const wasSet = new Set(was);
  return { kind: "changed", facts, removed: was.filter((l) => !nowSet.has(l)), added: now.filter((l) => !wasSet.has(l)) };
}
