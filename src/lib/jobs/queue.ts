import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { schema } from "@/db";
import { applyPlatformAi, loadPlatformAi } from "@/lib/platform-ai";
import { checkBudgetAlerts, raiseJobFailure, resolveJobFailure } from "@/lib/alerts";

const AI_JOB_TYPES = new Set(["research", "audit", "prompts", "pipeline", "content_review"]);
import type { Job, JobType } from "@/db/schema";
import { buildContext } from "@/lib/agents/context";
import { syncConversions, syncInventory } from "@/lib/agents/inventory";
import { runResearch } from "@/lib/agents/research";
import { runAudit } from "@/lib/agents/audit";
import { runPipeline } from "@/lib/agents/pipeline";
import { siteLocked } from "@/lib/billing/stripe";
import { runPromptInsights } from "@/lib/agents/ai-prompts";
import { syncGscDaily } from "@/lib/agents/gsc-daily";
import { runIndexingCheck } from "@/lib/agents/indexing-check";
import { runSiteAudit } from "@/lib/agents/site-audit";
import { runContentReview } from "@/lib/agents/content-review";
import { runCompetitorAnalysis } from "@/lib/agents/competitor-keywords";
import { JobStoppedError } from "./stop";

/** Adds a job unless the same job is already queued or running. Returns the job id. */
export async function enqueue(
  db: Db,
  siteId: string,
  type: JobType,
  payload: Record<string, unknown> = {},
  trigger: "schedule" | "manual" = "manual",
): Promise<string> {
  if (AI_JOB_TYPES.has(type) && (await siteLocked(db, siteId))) {
    throw new Error("This site is locked until its subscription is paid again. Update billing in Account > Plan.");
  }
  const active = await db
    .select({ id: schema.jobs.id, payload: schema.jobs.payload })
    .from(schema.jobs)
    .where(and(eq(schema.jobs.siteId, siteId), eq(schema.jobs.type, type), inArray(schema.jobs.status, ["queued", "running"])));
  const dup = active.find(
    (j) =>
      (j.payload.ticketId ?? null) === (payload.ticketId ?? null) &&
      Boolean(j.payload.briefOnly) === Boolean(payload.briefOnly) &&
      Boolean(j.payload.reviseWithNotes) === Boolean(payload.reviseWithNotes) &&
      Boolean(j.payload.qaOnly) === Boolean(payload.qaOnly) &&
      Boolean(j.payload.fixFromQa) === Boolean(payload.fixFromQa) &&
      (j.payload.postId ?? null) === (payload.postId ?? null) &&
      (j.payload.pageId ?? null) === (payload.pageId ?? null),
  );
  if (dup) return dup.id;
  const [job] = await db.insert(schema.jobs).values({ siteId, type, payload, trigger }).returning({ id: schema.jobs.id });
  return job.id;
}

/** Atomically claims the oldest due job. */
export async function claimNext(db: Db): Promise<Job | null> {
  const rows = await db.execute<{ id: string }>(sql`
    UPDATE jobs SET status = 'running', started_at = now()
    WHERE id = (
      SELECT id FROM jobs
      WHERE status = 'queued' AND run_at <= now()
        AND site_id NOT IN (SELECT site_id FROM jobs WHERE status = 'running' AND type IN ('pipeline','publish'))
      ORDER BY run_at ASC
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id`);
  const list = (Array.isArray(rows) ? rows : (rows as unknown as { rows: { id: string }[] }).rows) as { id: string }[];
  const id = list[0]?.id;
  if (!id) return null;
  const [job] = await db.select().from(schema.jobs).where(eq(schema.jobs.id, id)).limit(1);
  return job ?? null;
}

/**
 * Stops a job. A queued job never starts. A running job gets status "cancelled" at once;
 * its runner sees that, aborts the current AI call and ends at the next step.
 */
export async function stopJob(db: Db, jobId: string) {
  const [job] = await db.select().from(schema.jobs).where(eq(schema.jobs.id, jobId)).limit(1);
  if (!job || (job.status !== "queued" && job.status !== "running")) return false;
  const queued = job.status === "queued";
  await db
    .update(schema.jobs)
    .set({
      status: "cancelled",
      error: queued ? "Stopped before it started" : "Stopped by user",
      ...(queued ? { finishedAt: new Date() } : {}),
    })
    .where(and(eq(schema.jobs.id, jobId), inArray(schema.jobs.status, ["queued", "running"])));
  return true;
}

/** Puts back what a stopped job left half done, so the user can start it again. */
async function cleanUpAfterStop(db: Db, job: Job) {
  const ticketId = job.payload.ticketId as string | undefined;
  if (ticketId) {
    await db
      .update(schema.tickets)
      .set({ status: "todo", updatedAt: new Date() })
      .where(and(eq(schema.tickets.id, ticketId), inArray(schema.tickets.status, ["writing", "qa", "rewrite"])));
    await db
      .update(schema.tickets)
      .set({ status: "ready", updatedAt: new Date() })
      .where(and(eq(schema.tickets.id, ticketId), eq(schema.tickets.status, "publishing")));
  }
}

/**
 * A new site's first keyword research is followed by its first AI prompt check, so the check uses the keywords just found.
 * Runs when that research job ends, whether it succeeded or failed: the prompt check does not need the keyword list to work.
 */
async function chainFirstPromptCheck(db: Db, job: Job) {
  if (job.type !== "research" || !job.payload.firstSetup) return;
  await enqueue(db, job.siteId, "prompts", { firstSetup: true }, "manual").catch((e: Error) =>
    console.error("[site-setup] could not queue the first prompt check:", e.message),
  );
}

export async function runJob(db: Db, job: Job) {
  const lines: string[] = [];
  let lastFlush = 0;
  const flush = async () => {
    lastFlush = Date.now();
    await db.update(schema.jobs).set({ log: lines.join("\n") }).where(eq(schema.jobs.id, job.id));
  };
  const log = (msg: string) => {
    lines.push(`[${new Date().toISOString().slice(0, 19)}Z] ${msg}`);
    if (Date.now() - lastFlush > 1500) void flush();
  };

  // The user stops a job from another request: watch its status and abort.
  const stop = new AbortController();
  const watch = setInterval(async () => {
    try {
      const [row] = await db.select({ status: schema.jobs.status }).from(schema.jobs).where(eq(schema.jobs.id, job.id)).limit(1);
      if (row?.status === "cancelled") stop.abort();
    } catch {
      /* try again next time */
    }
  }, 1500);
  const stillRunning = and(eq(schema.jobs.id, job.id), eq(schema.jobs.status, "running"));

  try {
    const [site] = await db.select().from(schema.sites).where(eq(schema.sites.id, job.siteId)).limit(1);
    if (!site) throw new Error("Site was deleted");
    const [owner] = await db.select({ disabled: schema.users.disabled }).from(schema.users).where(eq(schema.users.id, site.ownerId)).limit(1);
    if (owner?.disabled) throw new Error("The account is disabled. Its jobs do not run.");
    const ticketId = job.payload.ticketId as string | undefined;
    const ctx = buildContext(db, applyPlatformAi(site, await loadPlatformAi(db)), log,{ jobId: job.id, jobType: job.type, ticketId, signal: stop.signal });
    // Credits are the only limit on AI work (checked where the work spends them). The dollar caps below only raise admin alerts.
    if (AI_JOB_TYPES.has(job.type)) {
      await checkBudgetAlerts(db, site).catch((err) => console.error("[alerts] budget check failed", err));
    }
    let result: Record<string, unknown>;
    switch (job.type) {
      case "inventory":
        result = await syncInventory(ctx);
        break;
      case "conversions":
        result = await syncConversions(ctx);
        break;
      case "gsc_daily":
        result = await syncGscDaily(ctx);
        break;
      case "research":
        result = await runResearch(ctx);
        break;
      case "audit":
        result = await runAudit(ctx);
        break;
      case "pipeline":
        if (!ticketId) throw new Error("pipeline job needs ticketId");
        result = await runPipeline(ctx, ticketId, {
          briefOnly: Boolean(job.payload.briefOnly),
          reviseWithNotes: Boolean(job.payload.reviseWithNotes),
          qaOnly: Boolean(job.payload.qaOnly),
          fixFromQa: Boolean(job.payload.fixFromQa),
        });
        break;
      case "prompts":
        result = await runPromptInsights(ctx, job.id);
        break;
      case "indexing":
        result = await runIndexingCheck(ctx);
        break;
      case "content_review":
        result = await runContentReview(ctx, { pageId: job.payload.pageId as string | undefined });
        break;
      case "competitors":
        result = await runCompetitorAnalysis(ctx);
        break;
      case "site_audit":
        result = await runSiteAudit(ctx);
        break;
      default:
        throw new Error(`Unknown job type ${job.type}`);
    }
    log("Done.");
    // A stop that came after the last step keeps "cancelled"; the work is still saved.
    await db.update(schema.jobs).set({ result, log: lines.join("\n"), finishedAt: new Date() }).where(eq(schema.jobs.id, job.id));
    await db.update(schema.jobs).set({ status: "done" }).where(stillRunning);
    await resolveJobFailure(db, job).catch((err) => console.error("[alerts]", err));
    await chainFirstPromptCheck(db, job);
  } catch (e) {
    if (e instanceof JobStoppedError || stop.signal.aborted) {
      log("Stopped by user. Work saved before this point is kept.");
      await db
        .update(schema.jobs)
        .set({ status: "cancelled", error: "Stopped by user", log: lines.join("\n"), finishedAt: new Date() })
        .where(eq(schema.jobs.id, job.id));
      await cleanUpAfterStop(db, job);
    } else {
      const message = (e as Error).message || String(e);
      log(`ERROR: ${message}`);
      await db.update(schema.jobs).set({ error: message, log: lines.join("\n"), finishedAt: new Date() }).where(eq(schema.jobs.id, job.id));
      await db.update(schema.jobs).set({ status: "failed" }).where(stillRunning);
      await raiseJobFailure(db, job, message).catch((err) => console.error("[alerts]", err));
      await chainFirstPromptCheck(db, job);
    }
  } finally {
    clearInterval(watch);
  }
}
