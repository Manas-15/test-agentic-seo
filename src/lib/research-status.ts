import { and, desc, eq, inArray } from "drizzle-orm";
import { schema, type Db } from "@/db";
import { timeAgo } from "@/lib/time-ago";

export type ResearchRun = { siteId: string; status: string; error: string | null; at: Date | null };

/** The newest keyword research job of each site, whatever its outcome. */
export async function latestResearchRuns(db: Db, siteIds: string[]): Promise<Map<string, ResearchRun>> {
  if (!siteIds.length) return new Map();
  const rows = await db
    .selectDistinctOn([schema.jobs.siteId], { siteId: schema.jobs.siteId, status: schema.jobs.status, error: schema.jobs.error, at: schema.jobs.finishedAt })
    .from(schema.jobs)
    .where(and(inArray(schema.jobs.siteId, siteIds), eq(schema.jobs.type, "research")))
    .orderBy(schema.jobs.siteId, desc(schema.jobs.createdAt));
  return new Map(rows.map((r) => [r.siteId, r]));
}

/**
 * What to say about the last keyword research: running, failed (with the reason), or when it last worked.
 * "never" is shown only when it has really never run, and a failure is never hidden behind it.
 */
export function researchStatus(lastResearchAt: Date | null, run?: ResearchRun): { text: string; failed: boolean } {
  if (run?.status === "running") return { text: "is running now", failed: false };
  if (run?.status === "queued") return { text: "is waiting to start", failed: false };
  const worked = lastResearchAt ? `last worked ${timeAgo(lastResearchAt)}` : null;
  if (run?.status === "failed" && (!lastResearchAt || !run.at || run.at > lastResearchAt)) {
    const why = (run.error ?? "").replace(/\s+/g, " ").trim().slice(0, 160).replace(/[.\s]+$/, "");
    return { text: `failed ${timeAgo(run.at)}${why ? `: ${why}` : ""}${worked ? `. It ${worked}` : ""}`, failed: true };
  }
  return { text: worked ?? "has not run yet", failed: false };
}
