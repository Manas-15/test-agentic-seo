import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { schema } from "@/db";
import { decryptSecrets, encryptSecrets } from "@/lib/crypto";

// X posting was removed from the product. Run once at worker start, so no old X work is left in the queue and no
// X credentials stay in the site settings. Safe to run every start: once nothing is left, it changes nothing.

const REMOVED_JOB_TYPES = ["distribute", "social_post"];

export async function removeXLeftovers(db: Db): Promise<{ cancelledJobs: number; sitesCleared: number }> {
  const cancelled = await db
    .update(schema.jobs)
    .set({ status: "cancelled", error: "X posting was removed from AgenticSEO", finishedAt: new Date() })
    .where(and(sql`${schema.jobs.type} IN (${sql.join(REMOVED_JOB_TYPES.map((t) => sql`${t}`), sql`, `)})`, inArray(schema.jobs.status, ["queued", "running"])))
    .returning({ id: schema.jobs.id });

  let sitesCleared = 0;
  const sites = await db.select({ id: schema.sites.id, secrets: schema.sites.secrets }).from(schema.sites);
  for (const site of sites) {
    if (!site.secrets) continue;
    const secrets = decryptSecrets(site.secrets) as Record<string, unknown>;
    const hasX = ["xAuth", "xClientId", "xClientSecret"].some((k) => k in secrets);
    if (!hasX) continue;
    delete secrets.xAuth;
    delete secrets.xClientId;
    delete secrets.xClientSecret;
    await db.update(schema.sites).set({ secrets: encryptSecrets(secrets as never) }).where(eq(schema.sites.id, site.id));
    sitesCleared++;
  }
  return { cancelledJobs: cancelled.length, sitesCleared };
}
