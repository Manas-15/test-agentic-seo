"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireSite } from "@/lib/auth";
import { decryptSecrets } from "@/lib/crypto";
import { findOpenTicketForUrl, nextTicketNumber, OPEN_STATUSES } from "@/lib/agents/context";
import { parseCompetitors } from "@/lib/integrations/ai-assistants";
import { normalizeKw } from "@/lib/seo/keyword-gap";
import { enqueue } from "@/lib/jobs/queue";
import { withDefaults } from "@/lib/site-config";
import type { TicketType } from "@/db/schema";

/** A keyword opportunity from the weekly research, as the Keywords page shows it. */
type OpportunityInput = {
  keyword: string;
  title?: string;
  type?: string;
  intent?: string;
  priority?: number;
  total?: number;
  secondaryKeywords?: string[];
  reason?: string;
  targetUrl?: string | null;
};

/** Makes a backlog ticket from a research opportunity. The writer writes its brief when the ticket is started, as with gap tickets. */
export async function createOpportunityTicketAction(siteId: string, opp: OpportunityInput) {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const keyword = opp.keyword.trim();
  if (!keyword) throw new Error("This opportunity has no keyword.");
  const open = await db
    .select({ number: schema.tickets.number, keyword: schema.tickets.keyword })
    .from(schema.tickets)
    .where(and(eq(schema.tickets.siteId, site.id), inArray(schema.tickets.status, [...OPEN_STATUSES])));
  const dup = open.find((t) => normalizeKw(t.keyword) === normalizeKw(keyword));
  if (dup) throw new Error(`There is already a ticket for this keyword (#${dup.number}).`);

  const number = await nextTicketNumber(db, site.id);
  await db.insert(schema.tickets).values({
    siteId: site.id,
    number,
    type: (opp.type || "new_content") as TicketType,
    source: "research",
    status: "backlog",
    priority: opp.priority ?? 2,
    score: opp.total ?? null,
    title: (opp.title || keyword).slice(0, 140),
    keyword,
    secondaryKeywords: opp.secondaryKeywords ?? [],
    intent: opp.intent ?? "",
    targetUrl: opp.targetUrl || null,
    evidence: { kind: "research", reason: opp.reason ?? "" },
    brief: "",
  });
  revalidatePath(`/sites/${siteId}`, "layout");
}

/** Queues the competitor keyword analysis. It uses no AI and no credits, but it makes paid requests on the site's DataForSEO account. */
export async function runCompetitorAnalysisAction(siteId: string) {
  const { site } = await requireSite(siteId);
  const secrets = decryptSecrets(site.secrets);
  if (!secrets.dataforseoLogin || !secrets.dataforseoPassword) throw new Error("Add your DataForSEO login first, in Settings under Data services.");
  if (!parseCompetitors(withDefaults(site.config).business.competitors).some((c) => c.domain)) {
    throw new Error('Add at least one competitor with its website in Settings > Business, one per line like "Name - https://example.com".');
  }
  await enqueue(await getDb(), site.id, "competitors", {}, "manual");
  revalidatePath(`/sites/${siteId}/keywords`);
}

/** Makes a backlog ticket from a gap: a refresh when we already have a page that ranks, otherwise a new article. */
export async function createGapTicketAction(siteId: string, gapId: string) {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const [gap] = await db.select().from(schema.competitorKeywords).where(and(eq(schema.competitorKeywords.id, gapId), eq(schema.competitorKeywords.siteId, site.id))).limit(1);
  if (!gap) throw new Error("That keyword is no longer in the analysis.");
  const open = await db
    .select({ number: schema.tickets.number, keyword: schema.tickets.keyword })
    .from(schema.tickets)
    .where(and(eq(schema.tickets.siteId, site.id), inArray(schema.tickets.status, [...OPEN_STATUSES])));
  const dup = open.find((t) => normalizeKw(t.keyword) === normalizeKw(gap.keyword));
  if (dup) throw new Error(`There is already a ticket for this keyword (#${dup.number}).`);

  const refresh = Boolean(gap.ourUrl) && gap.kind !== "missing";
  if (refresh) {
    const samePage = await findOpenTicketForUrl(db, site.id, gap.ourUrl);
    if (samePage) throw new Error(`This page already has ticket #${samePage.number}.`);
  }
  const rivals = gap.competitors.slice(0, 3).map((c) => `${c.domain} (position ${c.position})`).join(", ");
  const reason = `Competitors rank in the top 20 for "${gap.keyword}": ${rivals}. ${gap.ourPosition ? `Our page ranks at position ${gap.ourPosition}.` : "We have no page that ranks for it."}${gap.volume ? ` About ${gap.volume} searches a month.` : ""}`;
  const number = await nextTicketNumber(db, site.id);
  const [ticket] = await db
    .insert(schema.tickets)
    .values({
      siteId: site.id,
      number,
      type: refresh ? "refresh" : "new_content",
      source: "research",
      status: "backlog",
      priority: gap.opportunity >= 300 ? 1 : 2,
      title: `${refresh ? "Improve" : "Write about"}: ${gap.keyword}`.slice(0, 140),
      keyword: gap.keyword,
      intent: gap.intent ?? "",
      targetUrl: refresh ? gap.ourUrl : null,
      evidence: { kind: "competitor_gap", volume: gap.volume, difficulty: gap.difficulty, competitors: gap.competitors, ourPosition: gap.ourPosition, reason },
      brief: "",
    })
    .returning({ id: schema.tickets.id });
  await db.update(schema.competitorKeywords).set({ ticketId: ticket.id }).where(eq(schema.competitorKeywords.id, gap.id));
  revalidatePath(`/sites/${siteId}`, "layout");
}
