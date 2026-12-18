"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireSite } from "@/lib/auth";
import { explainShortfall, siteCanAfford } from "@/lib/billing/credits";
import { CREDIT_COST } from "@/lib/credits";
import { nextTicketNumber, OPEN_STATUSES } from "@/lib/agents/context";
import { enqueue } from "@/lib/jobs/queue";

/** Queues an AI review of existing articles (all due ones, or one page). Costs credits per article, so it checks the balance first. */
export async function runContentReviewAction(siteId: string, pageId?: string) {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  if (!(await siteCanAfford(db, site.id, CREDIT_COST.articleReview))) throw new Error(await explainShortfall(db, site.id, CREDIT_COST.articleReview));
  await enqueue(db, site.id, "content_review", pageId ? { pageId } : {}, "manual");
  revalidatePath(`/sites/${siteId}/existing`);
}

/** Turns a reviewed article's fixes into a refresh ticket in the backlog. The user starts it from the board. */
export async function createReviewTicketAction(siteId: string, pageId: string) {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const [page] = await db.select().from(schema.pages).where(and(eq(schema.pages.id, pageId), eq(schema.pages.siteId, site.id))).limit(1);
  if (!page?.contentReview) throw new Error("Review this article first.");
  const open = await db
    .select({ number: schema.tickets.number, targetUrl: schema.tickets.targetUrl })
    .from(schema.tickets)
    .where(and(eq(schema.tickets.siteId, site.id), inArray(schema.tickets.status, [...OPEN_STATUSES])));
  const dup = open.find((t) => t.targetUrl?.replace(/\/+$/, "") === page.url.replace(/\/+$/, ""));
  if (dup) throw new Error(`This page already has ticket #${dup.number}.`);

  const r = page.contentReview;
  const reason = `${r.summary}\n\nChanges to make:\n${r.fixes.map((f) => `- (priority ${f.priority}) ${f.fix} Why: ${f.why}`).join("\n")}`;
  await db.insert(schema.tickets).values({
    siteId: site.id,
    number: await nextTicketNumber(db, site.id),
    type: "refresh",
    source: "audit",
    status: "backlog",
    priority: r.fixes.some((f) => f.priority === 1) ? 1 : 2,
    title: `Refresh: ${page.title || page.path}`.slice(0, 140),
    keyword: r.mainKeyword || page.h1 || page.title || page.path,
    intent: "content_review",
    targetUrl: page.url,
    evidence: { kind: "content_review", score: page.contentScore, action: r.action, fixes: r.fixes, reason },
    brief: "",
  });
  revalidatePath(`/sites/${siteId}`, "layout");
}
