"use server";

import { isBlogTicket } from "@/lib/blog-scope";
import { googleCredential } from "@/lib/integrations/google-credential";
import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireSite } from "@/lib/auth";
import { findOpenTicketForUrl, nextTicketNumber } from "@/lib/agents/context";
import { decryptSecrets } from "@/lib/crypto";
import { emailConfigured, sendMail } from "@/lib/email";
import { brandedEmail } from "@/lib/branded-email";
import { enqueue } from "@/lib/jobs/queue";
import { withDefaults } from "@/lib/site-config";

/**
 * Queues a Search Console check of the next batch of pages. It runs in the background (the "indexing" job),
 * so the button returns at once. The site shows the job as running until it finishes.
 */
export async function runIndexingCheckAction(siteId: string) {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const cfg = withDefaults(site.config);
  const secrets = decryptSecrets(site.secrets);
  if (!cfg.gsc.property || !googleCredential(secrets)) {
    throw new Error("Connect Google Search Console first (Settings > Search Console).");
  }
  const [anyPage] = await db.select({ id: schema.pages.id }).from(schema.pages).where(eq(schema.pages.siteId, site.id)).limit(1);
  if (!anyPage) throw new Error("No pages found yet. Wait for the sitemap scan, then run the check again.");
  // A second click while the check runs returns the same job.
  await enqueue(db, site.id, "indexing", {}, "manual");
  revalidatePath(`/sites/${siteId}/indexing`);
}

/** Creates a content ticket for a page whose problem is the content, so a writer can fix it. */
export async function createIndexingTicketAction(siteId: string, checkId: string) {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const [check] = await db
    .select()
    .from(schema.indexingChecks)
    .where(and(eq(schema.indexingChecks.id, checkId), eq(schema.indexingChecks.siteId, site.id)))
    .limit(1);
  if (!check || check.category !== "content" || check.ticketId) return;
  // Phase 1: blog articles only.
  if (!isBlogTicket("refresh", check.url)) return;

  const [page] = await db.select().from(schema.pages).where(and(eq(schema.pages.siteId, site.id), eq(schema.pages.url, check.url))).limit(1);
  const path = page?.path ?? new URL(check.url).pathname;
  const keyword = (page?.title || path.replace(/[-/]+/g, " ")).trim().toLowerCase().slice(0, 120);
  const dup = await findOpenTicketForUrl(db, site.id, check.url);
  if (dup) {
    await db.update(schema.indexingChecks).set({ ticketId: dup.id }).where(eq(schema.indexingChecks.id, check.id));
    revalidatePath(`/sites/${siteId}/indexing`);
    return;
  }
  const number = await nextTicketNumber(db, site.id);
  const [ticket] = await db
    .insert(schema.tickets)
    .values({
      siteId: site.id,
      number,
      type: "refresh",
      source: "audit",
      status: "todo",
      priority: 1,
      title: `Fix indexing: ${keyword}`,
      keyword,
      targetUrl: check.url,
      evidence: { coverageState: check.coverageState, reason: check.reason },
      brief: `Google does not index this page. ${check.reason}\n\n${check.fix}`,
    })
    .returning({ id: schema.tickets.id });
  await db.update(schema.indexingChecks).set({ ticketId: ticket.id }).where(eq(schema.indexingChecks.id, check.id));
  revalidatePath(`/sites/${siteId}/indexing`);
  revalidatePath(`/sites/${siteId}/board`);
}

/** Sends every technical problem that has not been sent yet to the developers, by email, with the exact fix for each page. */
export async function sendTechnicalToDevsAction(siteId: string) {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const devEmail = process.env.DEV_TEAM_EMAIL?.trim();
  if (!devEmail) throw new Error("Set DEV_TEAM_EMAIL in the environment settings to send these to developers.");
  if (!emailConfigured()) throw new Error("Email is not set up, so nothing was sent.");

  const rows = await db
    .select()
    .from(schema.indexingChecks)
    .where(and(eq(schema.indexingChecks.siteId, site.id), eq(schema.indexingChecks.category, "technical")));
  const pending = rows.filter((r) => !r.handedOffAt);
  if (pending.length === 0) return;

  const lines = pending.map((r, i) => `${i + 1}. ${r.url}\n   Google says: ${r.coverageState || r.reason}\n   Fix: ${r.fix}`);
  try {
    await sendMail(
      brandedEmail({
        to: devEmail,
        subject: `Indexing problems on ${site.name}: ${pending.length} page${pending.length === 1 ? "" : "s"}`,
        heading: `Indexing problems for ${site.name}`,
        paragraphs: [
          `Found in Google Search Console for ${site.siteUrl}.`,
          ...lines,
          "After the fix, the page can be checked again from AgenticSEO.",
        ],
      }),
    );
  } catch (e) {
    throw new Error(`The email could not be sent: ${(e as Error).message}`);
  }
  await db
    .update(schema.indexingChecks)
    .set({ handedOffAt: new Date() })
    .where(inArray(schema.indexingChecks.id, pending.map((r) => r.id)));
  revalidatePath(`/sites/${siteId}/indexing`);
  return;
}
