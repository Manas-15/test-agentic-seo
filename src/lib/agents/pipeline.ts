import { onSiteOrigin } from "@/lib/site-url";
import "server-only";
import { isFactsConflict } from "@/lib/qa/asks";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { schema } from "@/db";
import type { Ticket, TicketStatus } from "@/db/schema";
import { getArticle } from "./article-store";
import type { AgentContext } from "./context";
import { writeArticle, type ReviewInput } from "./writer";
import { runQa } from "./qa";
import { screenshotsAvailable } from "@/lib/integrations/screenshots";
import { explainUnfixed } from "./unfixed";
import { exactTitleIn } from "./content-context";
import { writeBrief } from "./brief";
import { refreshApprovedFacts } from "./facts-refresh";
import { enqueue } from "@/lib/jobs/queue";
import { requireSiteCredits, refundSiteCredits } from "@/lib/billing/credits";
import { CREDIT_COST } from "@/lib/credits";

const WRITABLE = ["new_content", "refresh", "landing_page", "comparison", "internal_links", "snippet"];

async function setStatus(ctx: AgentContext, ticketId: string, status: TicketStatus, extra: Partial<Ticket> = {}) {
  await ctx.db
    .update(schema.tickets)
    .set({ status, updatedAt: new Date(), ...extra })
    .where(eq(schema.tickets.id, ticketId));
}

async function loadTicket(ctx: AgentContext, ticketId: string) {
  const [t] = await ctx.db.select().from(schema.tickets).where(eq(schema.tickets.id, ticketId)).limit(1);
  if (!t || t.siteId !== ctx.site.id) throw new Error("Ticket not found");
  return t;
}

/**
 * Steps 3-5: writer -> QA -> rewrite until QA passes (or attempts run out) -> publish.
 * An article is only published after QA passes.
 */
export async function ensureBrief(ctx: AgentContext, ticket: Ticket): Promise<Ticket> {
  if (ticket.brief.trim()) return ticket;
  ctx.log(`Ticket #${ticket.number} has no brief. Writing one.`);
  const { brief, serpData } = await writeBrief(ctx, {
    type: ticket.type,
    title: ticket.title,
    keyword: ticket.keyword,
    secondaryKeywords: ticket.secondaryKeywords,
    intent: ticket.intent,
    targetUrl: ticket.targetUrl,
    proposedSlug: ticket.proposedSlug,
    // Keep the research or audit evidence when a brief is rewritten.
    evidence:
      ticket.source === "manual"
        ? "Manual ticket from the team."
        : JSON.stringify({ ...ticket.evidence, serp: undefined }).slice(0, 4000),
    reason: typeof ticket.evidence.reason === "string" ? ticket.evidence.reason : "The team asked for this topic.",
  });
  await ctx.db
    .update(schema.tickets)
    .set({ brief, evidence: { ...ticket.evidence, serp: serpData }, updatedAt: new Date() })
    .where(eq(schema.tickets.id, ticket.id));
  return loadTicket(ctx, ticket.id);
}

export async function runPipeline(
  ctx: AgentContext,
  ticketId: string,
  opts: { briefOnly?: boolean; reviseWithNotes?: boolean; qaOnly?: boolean; fixFromQa?: boolean } = {},
) {
  let ticket = await loadTicket(ctx, ticketId);
  // A page address that points at localhost (read from a dev copy of the sitemap) is moved onto the live site before anything reads the page.
  const liveUrl = onSiteOrigin(ctx.site.siteUrl, ticket.targetUrl);
  if (liveUrl !== ticket.targetUrl) {
    await ctx.db.update(schema.tickets).set({ targetUrl: liveUrl }).where(eq(schema.tickets.id, ticket.id));
    ctx.log(`The page to improve was ${ticket.targetUrl}. Using ${liveUrl}.`);
    ticket = await loadTicket(ctx, ticketId);
  }
  // Check the current draft again (for example after QA rules or facts changed). No rewrite, no publish.
  if (opts.qaOnly) {
    if (!ticket.currentArticleId) throw new Error("There is no draft to check yet.");
    const article = await getArticle(ctx, ticket.currentArticleId);
    await setStatus(ctx, ticket.id, "qa");
    const qa = await runQa(ctx, ticket, article);
    await setStatus(ctx, ticket.id, qa.passed ? "ready" : "needs_human", {
      lastError: qa.passed ? null : `QA failed on v${article.version} (${qa.score}/40). Read the QA report, then click "Rewrite and QA again".`,
    });
    return { passed: qa.passed };
  }
  if (!WRITABLE.includes(ticket.type)) throw new Error(`Ticket type "${ticket.type}" needs a human. The writer does not handle it.`);
  // Read the website again before the brief and the draft, so the writer and QA use today's prices and limits.
  // A failed check never stops the article: it is written with the facts already saved.
  const facts = await refreshApprovedFacts(ctx);
  if (facts.status !== "skipped") ctx.log(facts.note);
  for (const line of facts.removed.slice(0, 8)) ctx.log(`Approved fact removed: ${line}`);
  for (const line of facts.added.slice(0, 8)) ctx.log(`Approved fact added: ${line}`);
  ticket = await ensureBrief(ctx, ticket);
  if (opts.briefOnly) return { passed: false, briefOnly: true };
  // A new article costs credits. Revising an existing draft is free. The credits come back if no draft is saved.
  const chargedForArticle = !ticket.currentArticleId;
  if (chargedForArticle) {
    try {
      await requireSiteCredits(ctx.db, ctx.site.id, CREDIT_COST.article, `New article: ${ticket.title}`.slice(0, 120));
    } catch (e) {
      // Save the reason on the article so its page (and the board) can tell the person why nothing was written.
      await setStatus(ctx, ticket.id, "todo", { lastError: (e as Error).message });
      throw e;
    }
  }

  const maxAttempts = ctx.config.qa.maxRewrites + 1;
  let previous: Parameters<typeof writeArticle>[2];
  let passed = false;
  let lastScore = 0;
  let factsConflict = false;
  let conflictStreak = 0;

  // Rewrite after a failed QA: the first attempt starts from the current draft and the fixes QA listed for it.
  // Without this, the click writes a new article from the brief and the same problems come back.
  if (opts.fixFromQa && ticket.currentArticleId && !opts.reviseWithNotes) {
    const [report] = await ctx.db
      .select()
      .from(schema.qaReports)
      .where(eq(schema.qaReports.articleId, ticket.currentArticleId))
      .orderBy(desc(schema.qaReports.createdAt))
      .limit(1);
    if (report && !report.passed) {
      previous = { article: await getArticle(ctx, ticket.currentArticleId), qa: report };
      ctx.log(`Rewriting from draft v${previous.article.version} with the ${report.requiredFixes.length} fix(es) from its QA report.`);
    }
  }

  // Revise with review notes: start from the current draft and the open notes.
  let review: ReviewInput | undefined;
  let noteIds: string[] = [];
  if (opts.reviseWithNotes) {
    const notes = await ctx.db
      .select()
      .from(schema.reviewNotes)
      .where(and(eq(schema.reviewNotes.ticketId, ticket.id), eq(schema.reviewNotes.status, "open")))
      .orderBy(asc(schema.reviewNotes.createdAt));
    const base = ticket.currentArticleId ? await getArticle(ctx, ticket.currentArticleId) : undefined;
    if (!notes.length) throw new Error("There are no open review notes to apply.");
    if (!base) throw new Error("There is no draft to revise yet.");
    review = { base, notes };
    noteIds = notes.map((n) => n.id);
    ctx.log(`Revising v${base.version} with ${notes.length} review note(s).`);
  }

  try {
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      await setStatus(ctx, ticket.id, attempt === 1 ? "writing" : "rewrite", { attempts: ticket.attempts + attempt, lastError: null });
      // The last automatic rewrite removes unsupported claims instead of rewording them. QA still checks it.
      const article = await writeArticle(ctx, ticket, previous, review, attempt > 1 && attempt === maxAttempts);
      if (attempt === 1 && noteIds.length) {
        await ctx.db.update(schema.reviewNotes).set({ status: "applied" }).where(inArray(schema.reviewNotes.id, noteIds));
      }
      await setStatus(ctx, ticket.id, "qa");
      const qa = await runQa(ctx, ticket, article);
      lastScore = qa.score;
      if (qa.passed) {
        passed = true;
        break;
      }
      // The same facts conflict twice in a row means rewriting is not fixing it. Stop instead of spending the other attempts.
      // One failure is not enough: the first rewrite after the facts change must run, because the old draft and brief carry the old facts.
      conflictStreak = qa.criticalFails.some(isFactsConflict) ? conflictStreak + 1 : 0;
      if (conflictStreak >= 2) {
        factsConflict = true;
        lastScore = qa.score;
        ctx.log("The same facts conflict came back after a rewrite. Stopping until the approved facts or the live pages are fixed.");
        break;
      }
      ctx.log(`QA failed attempt ${attempt} of ${maxAttempts}. ${attempt < maxAttempts ? "Sending back to the writer." : ""}`);
      previous = { article, qa };
      ticket = await loadTicket(ctx, ticket.id);
    }
  } catch (e) {
    await setStatus(ctx, ticket.id, "todo", { lastError: (e as Error).message });
    if (chargedForArticle && !(await loadTicket(ctx, ticket.id)).currentArticleId) {
      await refundSiteCredits(ctx.db, ctx.site.id, CREDIT_COST.article, `Article failed before a draft was saved: ${ticket.title}`.slice(0, 120));
    }
    throw e;
  }

  if (!passed && factsConflict) {
    await setStatus(ctx, ticket.id, "needs_human", {
      lastError: `Your approved product facts do not match your live website (score ${lastScore}/40). Click "Needs your decision", update the approved facts, then rewrite.`,
    });
    return { passed: false };
  }

  if (!passed) {
    const lastQa = previous?.qa;
    const unfixed = lastQa
      ? explainUnfixed(lastQa, {
          titleLocked: !!exactTitleIn([ticket.brief]),
          screenshots: screenshotsAvailable(ctx.config, ctx.secrets),
          approvedFacts: [ctx.config.business.productFacts ?? "", ticket.brief].join("\n"),
        })
      : [];
    await setStatus(ctx, ticket.id, "needs_human", {
      lastError: [`QA failed ${maxAttempts} times (last score ${lastScore}/40). The writer could not fix these items:`, ...unfixed].join("\n"),
    });
    for (const line of unfixed) ctx.log(`Still open: ${line}`);
    return { passed: false };
  }

  await setStatus(ctx, ticket.id, "ready");
  ctx.log("Article is ready. Waiting for approval to publish.");
  return { passed: true };
}


