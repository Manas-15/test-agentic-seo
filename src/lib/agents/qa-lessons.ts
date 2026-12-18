import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db";
import { schema } from "@/db";

// When the AI reviewer fails an article on a critical point, that point is saved as a team lesson for the site, so the
// next brief and writer avoid it. Code checks are not saved: their rules are already in every brief (lib/qa/rules.ts).

/** Most writing lessons a site keeps active. The oldest are switched off when there are more. */
export const MAX_QA_LESSONS = 25;
const MAX_LESSON_CHARS = 300;

/** The lesson text for one reviewer finding, as the writer and brief read it. */
export function lessonText(finding: string): string {
  const clean = finding.replace(/\s+/g, " ").trim().slice(0, MAX_LESSON_CHARS);
  return clean ? `Avoid this QA failure from a past draft: ${clean}` : "";
}

/**
 * Saves new lessons for a site. A lesson already active is not repeated. Keeps at most MAX_QA_LESSONS active
 * writing lessons. Returns how many new lessons were saved.
 */
export async function recordQaLessons(db: Db, siteId: string, findings: string[]): Promise<number> {
  const wanted = [...new Set(findings.map(lessonText).filter(Boolean))];
  if (!wanted.length) return 0;

  const active = await db
    .select({ id: schema.learnings.id, content: schema.learnings.content })
    .from(schema.learnings)
    .where(and(eq(schema.learnings.siteId, siteId), eq(schema.learnings.scope, "writing"), eq(schema.learnings.active, true)))
    .orderBy(asc(schema.learnings.createdAt));

  const have = new Set(active.map((l) => l.content));
  const fresh = wanted.filter((w) => !have.has(w));
  if (fresh.length) {
    await db.insert(schema.learnings).values(fresh.map((content) => ({ siteId, scope: "writing" as const, content, active: true })));
  }

  // Read the active list again, now with the new lessons, and switch off the oldest beyond the cap.
  const all = await db
    .select({ id: schema.learnings.id })
    .from(schema.learnings)
    .where(and(eq(schema.learnings.siteId, siteId), eq(schema.learnings.scope, "writing"), eq(schema.learnings.active, true)))
    .orderBy(asc(schema.learnings.createdAt));
  const extra = all.length - MAX_QA_LESSONS;
  if (extra > 0) {
    await db
      .update(schema.learnings)
      .set({ active: false })
      .where(inArray(schema.learnings.id, all.slice(0, extra).map((l) => l.id)));
  }
  return fresh.length;
}
