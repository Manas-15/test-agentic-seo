import "server-only";
import { eq, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { schema } from "@/db";
import { decryptSecrets } from "@/lib/crypto";
import { pullRequestStatus } from "@/lib/integrations/github-app";

/**
 * Asks GitHub about each open pull request that AgenticSEO opened for a ticket. A merged pull request publishes the
 * ticket (the change is live once the customer's deploy runs); a closed one is recorded so the next click opens a new one.
 * Called from the scheduler, about every 15 minutes.
 */
export async function checkOpenPullRequests(db: Db, now = new Date()): Promise<{ checked: number; merged: number; closed: number }> {
  const rows = await db
    .select()
    .from(schema.tickets)
    .where(sql`${schema.tickets.githubPr}->>'state' = 'open'`)
    .limit(50);
  const counts = { checked: 0, merged: 0, closed: 0 };
  for (const ticket of rows) {
    const pr = ticket.githubPr;
    if (!pr) continue;
    try {
      const [site] = await db.select().from(schema.sites).where(eq(schema.sites.id, ticket.siteId)).limit(1);
      const installationId = site?.secrets ? decryptSecrets(site.secrets).githubApp?.installationId : undefined;
      if (!installationId) continue;
      const state = await pullRequestStatus(installationId, pr.repo, pr.number);
      counts.checked++;
      const checkedAt = now.toISOString();
      if (state === "open") {
        await db.update(schema.tickets).set({ githubPr: { ...pr, checkedAt } }).where(eq(schema.tickets.id, ticket.id));
        continue;
      }
      if (state === "merged") counts.merged++;
      else counts.closed++;
      await db
        .update(schema.tickets)
        .set({
          githubPr: { ...pr, state, checkedAt },
          ...(state === "merged"
            ? { status: "published", publishedUrl: ticket.targetUrl, completedAt: now }
            : {}),
          updatedAt: now,
        })
        .where(eq(schema.tickets.id, ticket.id));
    } catch (e) {
      console.error("[github] could not check pull request", pr.url, (e as Error).message);
    }
  }
  return counts;
}
