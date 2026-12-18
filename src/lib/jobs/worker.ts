import "server-only";
import { eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { claimNext, runJob } from "./queue";
import { schedulerTick } from "./scheduler";
import { raiseAlert } from "@/lib/alerts";
import { removeXLeftovers } from "./x-cleanup";

const g = globalThis as unknown as { __agenticSeoWorker?: boolean };

/** Background loop: runs the scheduler every minute and processes queued jobs. One per server process. */
export async function startWorker() {
  if (g.__agenticSeoWorker) return;
  g.__agenticSeoWorker = true;
  const db = await getDb();
  const concurrency = Math.max(1, Number(process.env.WORKER_CONCURRENCY || 2));

  // Recover from a crash or restart: nothing can still be running.
  await db
    .update(schema.jobs)
    .set({ status: "failed", error: "Interrupted by a server restart", finishedAt: new Date() })
    .where(eq(schema.jobs.status, "running"));
  await db.update(schema.tickets).set({ status: "todo" }).where(inArray(schema.tickets.status, ["writing", "qa", "rewrite"]));
  await db.update(schema.tickets).set({ status: "ready" }).where(eq(schema.tickets.status, "publishing"));
  // X posting was removed: cancel its old jobs and clear its credentials (no effect once done).
  await removeXLeftovers(db).catch((e) => console.error("[agentic-seo] X cleanup failed", e));

  let running = 0;
  let lastTick = 0;
  const loop = async () => {
    try {
      if (Date.now() - lastTick > 60_000) {
        lastTick = Date.now();
        await schedulerTick(db);
      }
      while (running < concurrency) {
        const job = await claimNext(db);
        if (!job) break;
        running++;
        void runJob(db, job).finally(() => running--);
      }
    } catch (e) {
      console.error("[agentic-seo worker]", e);
      await raiseAlert(db, {
        key: "worker",
        kind: "worker",
        severity: "critical",
        title: "The background worker hit an error",
        detail: (e as Error)?.message ?? String(e),
      }).catch(() => {});
    }
    setTimeout(loop, 3000);
  };
  console.log(`[agentic-seo] worker started (concurrency ${concurrency})`);
  void loop();
}
