// Decides what kind of ticket a page's audit issues should become. Pure code, so it can be tested on its own.
import type { AuditIssue } from "./page-audit";

/** Problems only a person with site access can fix. */
const TECHNICAL = new Set(["noindex", "http_error", "canonical_other", "viewport_missing"]);
/** Problems fixed by rewriting the title, description or headings. */
const SNIPPET = new Set(["title_missing", "title_long", "title_short", "title_duplicate", "meta_missing", "meta_long", "meta_short", "meta_duplicate", "h1_missing", "h1_multiple", "og_missing"]);

export type AuditTicketPlan = {
  type: "technical" | "snippet" | "internal_links" | "refresh";
  priority: 1 | 2 | 3;
  reason: string;
  /** Ready-made brief for technical tickets. Content tickets get their brief written later, when the user starts them. */
  brief: string;
};

/** Returns null when the page has nothing worth a ticket (only small issues). */
export function classifyAuditFixes(issues: AuditIssue[]): AuditTicketPlan | null {
  const meaningful = issues.filter((i) => i.severity !== "low" || SNIPPET.has(i.code));
  if (meaningful.length === 0) return null;
  const technical = meaningful.filter((i) => TECHNICAL.has(i.code));
  const priority = issues.some((i) => i.severity === "high") ? 1 : 2;
  const list = meaningful.map((i) => `- ${i.message} ${i.fix}`).join("\n");
  const reason = `The site audit found problems on this page:\n${list}`;
  if (technical.length) return { type: "technical", priority, reason, brief: `## Technical issue\n${list}\n\n## Why it matters\nThese problems stop Google from showing the page well or at all.` };
  const content = meaningful.filter((i) => !TECHNICAL.has(i.code));
  if (content.every((i) => SNIPPET.has(i.code))) return { type: "snippet", priority, reason, brief: "" };
  if (content.every((i) => i.code === "few_links")) return { type: "internal_links", priority, reason, brief: "" };
  return { type: "refresh", priority, reason, brief: "" };
}
