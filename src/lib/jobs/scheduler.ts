import { googleCredential } from "@/lib/integrations/google-credential";
import "server-only";
import { and, asc, desc, eq, gt, inArray, lte, notInArray } from "drizzle-orm";
import type { Db } from "@/db";
import { schema } from "@/db";
import { withDefaults } from "@/lib/site-config";
import { decryptSecrets } from "@/lib/crypto";
import { siteCanAfford } from "@/lib/billing/credits";
import { CREDIT_COST } from "@/lib/credits";
import { runHealthChecks, sendAlertDigests } from "@/lib/alerts";
import { sendDueLifecycleEmails } from "@/lib/lifecycle/dispatch";
import { enqueueDigests } from "@/lib/digest/schedule";
import { enqueueContentEmails } from "@/lib/content-email/schedule";
import { siteLocked } from "@/lib/billing/stripe";
import { parseCompetitors } from "@/lib/integrations/ai-assistants";
import { enqueue } from "./queue";
import { isPageUrl } from "@/lib/agents/content-context";
import { checkOpenPullRequests } from "@/lib/integrations/pr-status";

const HOUR = 3600_000;
const DAY = 24 * HOUR;

let lastHealthAt = 0;
let lastDigestAt = 0;
let lastPullRequestCheckAt = 0;

function due(last: Date | null, day: number, hour: number, minute: number, now: Date) {
  if (last && now.getTime() - last.getTime() < 6 * DAY) return false;
  if (last && now.getTime() - last.getTime() > 8 * DAY) return true; // missed the slot; catch up
  return now.getUTCDay() === day && now.getUTCHours() * 60 + now.getUTCMinutes() >= hour * 60 + minute;
}

/** Creates scheduled jobs: daily Search Console pull, weekly research (step 2), weekly audit (step 6), and writer pickup (step 3). */
export async function schedulerTick(db: Db, now = new Date()) {
  // Health checks (alerts for admins) every 15 minutes, not every tick.
  if (now.getTime() - lastHealthAt > 15 * 60_000) {
    lastHealthAt = now.getTime();
    await runHealthChecks(db, now).catch((e) => console.error("[alerts] health check failed", e));
  }
  // Merged GitHub pull requests publish their ticket. Checked every 15 minutes, a few GitHub calls each time.
  if (now.getTime() - lastPullRequestCheckAt > 15 * 60_000) {
    lastPullRequestCheckAt = now.getTime();
    await checkOpenPullRequests(db, now).catch((e) => console.error("[github] pull request check failed", e));
  }
  // Alert emails go out as one summary every 30 minutes, so a busy hour sends one email, not many.
  if (now.getTime() - lastDigestAt > 30 * 60_000) {
    lastDigestAt = now.getTime();
    await sendAlertDigests(db).catch((e) => console.error("[alerts] could not send the alert summary", e));
  }
  // Account digests: one row per account per period (Monday 01:30 UTC = 07:00 IST, or daily at the same time if chosen). Only when sending is on.
  await enqueueDigests(db, now).catch((e) => console.error("[digest] could not queue the account digests", e));
  // Content emails: the morning "ready to publish" alert, the weekly AI answers report and the weekly content impact email.
  await enqueueContentEmails(db, now).catch((e) => console.error("[content-email] could not queue the content emails", e));
  // Onboarding emails and digests: whatever is due goes out now. Off unless LIFECYCLE_EMAIL_MODE is set (see lifecycle/config.ts).
  await sendDueLifecycleEmails(db, now).catch((e) => console.error("[lifecycle] the onboarding email run failed", e));
  // Sites of disabled accounts get no scheduled jobs.
  const disabledOwners = db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.disabled, true));
  const sites = await db.select().from(schema.sites).where(notInArray(schema.sites.ownerId, disabledOwners));
  for (const site of sites) {
    const cfg = withDefaults(site.config);
    if (!site.secrets) continue;
    if (await siteLocked(db, site.id)) continue;
    const decrypted = decryptSecrets(site.secrets);

    // Search Console daily numbers: a read-only pull, once a day, even when the agent schedule is off.
    if (googleCredential(decrypted) && cfg.gsc.property && (!site.lastGscDailyAt || now.getTime() - site.lastGscDailyAt.getTime() > 20 * HOUR)) {
      await enqueue(db, site.id, "gsc_daily", {}, "schedule");
    }

    // Research and audit only run when the schedule is on and the user has set up a site with an AI key.
    if (!cfg.schedule.enabled) continue;

    // On-page site audit: weekly, reads pages only (no AI, no credits).
    const [lastSiteAudit] = await db
      .select({ at: schema.jobs.createdAt })
      .from(schema.jobs)
      .where(and(eq(schema.jobs.siteId, site.id), eq(schema.jobs.type, "site_audit")))
      .orderBy(desc(schema.jobs.createdAt))
      .limit(1);
    if (!lastSiteAudit || now.getTime() - lastSiteAudit.at.getTime() > 7 * DAY) {
      await enqueue(db, site.id, "site_audit", {}, "schedule");
    }

    // Competitor keyword gaps: monthly, only when DataForSEO and a competitor website are set (it uses the site's own DataForSEO account).
    if (decrypted.dataforseoLogin && decrypted.dataforseoPassword && parseCompetitors(cfg.business.competitors).some((c) => c.domain)) {
      const [lastGap] = await db
        .select({ at: schema.jobs.createdAt })
        .from(schema.jobs)
        .where(and(eq(schema.jobs.siteId, site.id), eq(schema.jobs.type, "competitors")))
        .orderBy(desc(schema.jobs.createdAt))
        .limit(1);
      if (!lastGap || now.getTime() - lastGap.at.getTime() > 30 * DAY) await enqueue(db, site.id, "competitors", {}, "schedule");
    }

    if (due(site.lastResearchAt, cfg.schedule.researchDay, cfg.schedule.hourUtc, cfg.schedule.minuteUtc, now)) {
      await enqueue(db, site.id, "research", {}, "schedule");
    }
    // The audit reads Search Console. Without it, do not queue a job at all (it would fail and repeat every tick).
    const searchConsoleConnected = Boolean(googleCredential(decrypted) && cfg.gsc.property);
    if (searchConsoleConnected && due(site.lastAuditAt, cfg.schedule.auditDay, cfg.schedule.hourUtc, cfg.schedule.minuteUtc, now)) {
      await enqueue(db, site.id, "audit", {}, "schedule");
    }
    // AI prompt insights: weekly, right after keyword research.
    if (
      cfg.aiVisibility.enabled &&
      site.lastResearchAt &&
      (!site.lastPromptsAt || (site.lastPromptsAt < site.lastResearchAt && now.getTime() - site.lastPromptsAt.getTime() > 6 * DAY))
    ) {
      await enqueue(db, site.id, "prompts", {}, "schedule");
    }

    if (!cfg.schedule.writerAutoPickup) continue;
    const busy = await db
      .select({ id: schema.jobs.id })
      .from(schema.jobs)
      .where(and(eq(schema.jobs.siteId, site.id), eq(schema.jobs.type, "pipeline"), inArray(schema.jobs.status, ["queued", "running"])))
      .limit(1);
    if (busy.length) continue;
    // No automatic pickups when the account cannot pay for an article (the ticket waits for credits).
    if (!(await siteCanAfford(db, site.id, CREDIT_COST.article))) continue;
    const thisWeek = await db
      .select({ id: schema.jobs.id })
      .from(schema.jobs)
      .where(
        and(
          eq(schema.jobs.siteId, site.id),
          eq(schema.jobs.type, "pipeline"),
          eq(schema.jobs.trigger, "schedule"),
          gt(schema.jobs.createdAt, new Date(now.getTime() - 7 * DAY)),
        ),
      );
    if (thisWeek.length >= cfg.schedule.articlesPerWeek) continue;
    // Spread the weekly quota: at most one auto-pickup per day.
    const today = thisWeek.length
      ? await db
          .select({ id: schema.jobs.id })
          .from(schema.jobs)
          .where(
            and(
              eq(schema.jobs.siteId, site.id),
              eq(schema.jobs.type, "pipeline"),
              eq(schema.jobs.trigger, "schedule"),
              gt(schema.jobs.createdAt, new Date(now.getTime() - DAY)),
            ),
          )
          .limit(1)
      : [];
    if (today.length) continue;

    // Phase 1: the automatic writer only takes blog articles and listicles. Page tickets (any address outside /blog/) wait.
    const candidates = await db
      .select({ id: schema.tickets.id, targetUrl: schema.tickets.targetUrl })
      .from(schema.tickets)
      .where(and(eq(schema.tickets.siteId, site.id), eq(schema.tickets.status, "todo"), notInArray(schema.tickets.type, ["technical"])))
      .orderBy(asc(schema.tickets.priority), desc(schema.tickets.score), asc(schema.tickets.createdAt))
      .limit(50);
    const next = candidates.find((t) => !isPageUrl(t.targetUrl));
    if (next) await enqueue(db, site.id, "pipeline", { ticketId: next.id }, "schedule");
  }
}
