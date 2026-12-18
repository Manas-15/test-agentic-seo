import "server-only";
import { asc, eq, isNull, isNotNull, sql, and, ne } from "drizzle-orm";
import { schema } from "@/db";
import { applyDuplicateIssues, auditPage, type AuditIssue } from "@/lib/seo/page-audit";
import { syncInventory } from "./inventory";
import { nextTicketNumber } from "./context";
import { existingWork } from "./research";
import { classifyAuditFixes } from "@/lib/seo/audit-tickets";
import { runAgentReadiness } from "./agent-readiness";
import type { AgentContext } from "./context";

/** Pages one run reads. Later runs continue with the pages not audited yet, then the oldest audit. */
export const PAGES_PER_AUDIT = 60;
const PARALLEL = 4;
const UA = "AgenticSEO-Bot/1.0 (+site audit)";

/** Host without a leading "www.", so www.example.com and example.com count as the same site. */
function siteHost(u: string): string {
  try {
    return new URL(u).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return "";
  }
}

async function fetchHtml(url: string): Promise<{ status: number; html: string; finalUrl: string }> {
  try {
    const res = await fetch(url, { headers: { "user-agent": UA, accept: "text/html" }, signal: AbortSignal.timeout(15_000), redirect: "follow" });
    const finalUrl = res.url || url;
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !/html/i.test(type)) return { status: res.status, html: "", finalUrl };
    return { status: res.status, html: (await res.text()).slice(0, 1_500_000), finalUrl };
  } catch {
    return { status: 0, html: "", finalUrl: url };
  }
}

/**
 * On-page SEO audit. Reads the next batch of the site's pages (no AI, no credits), checks title, meta description, headings,
 * canonical, noindex, content length, images, links, structured data and mobile tags, and stores a score and the issues per page.
 */
export async function runSiteAudit(ctx: AgentContext) {
  const { db, site } = ctx;
  const [any] = await db.select({ id: schema.pages.id }).from(schema.pages).where(eq(schema.pages.siteId, site.id)).limit(1);
  if (!any) {
    ctx.log("No pages known yet. Reading the sitemap first.");
    await syncInventory(ctx);
  }

  // Not audited yet first, then the oldest audit. Tag and archive pages are not worth auditing.
  const batch = await db
    .select()
    .from(schema.pages)
    .where(and(eq(schema.pages.siteId, site.id), ne(schema.pages.pageType, "archive")))
    .orderBy(sql`${schema.pages.auditedAt} asc nulls first`, asc(schema.pages.path))
    .limit(PAGES_PER_AUDIT);
  if (batch.length === 0) throw new Error("No pages found. Check that your site has a sitemap, then run the audit again.");

  ctx.log(`Auditing ${batch.length} page${batch.length === 1 ? "" : "s"}`);
  let done = 0;
  for (let i = 0; i < batch.length; i += PARALLEL) {
    await Promise.all(
      batch.slice(i, i + PARALLEL).map(async (p) => {
        const { status, html, finalUrl } = await fetchHtml(p.url);
        // The page redirects to another domain (or is listed under one): it is not this site's page, so no audit and no ticket.
        if (siteHost(finalUrl) !== siteHost(site.siteUrl)) {
          await db
            .update(schema.pages)
            .set({ httpStatus: status || null, seoScore: null, seoIssues: [], auditedAt: new Date() })
            .where(eq(schema.pages.id, p.id));
          done++;
          ctx.log(`${done}/${batch.length} ${p.path}: leads to another site (${siteHost(finalUrl) || finalUrl}), not audited`);
          return;
        }
        const a = html ? auditPage(p.url, html, { pageType: p.pageType, status }) : null;
        const issues: AuditIssue[] = a
          ? a.issues
          : [{ code: "http_error", severity: "high", message: status ? `The page answers with HTTP ${status} or is not an HTML page.` : "The page could not be reached.", fix: "Check that the page is live, or remove it from the sitemap." }];
        await db
          .update(schema.pages)
          .set({
            title: a?.title || p.title,
            metaDescription: a?.metaDescription ?? "",
            h1: a?.h1[0] ?? "",
            wordCount: a?.wordCount ?? null,
            httpStatus: status || null,
            seoScore: a ? a.score : 0,
            seoIssues: issues,
            auditedAt: new Date(),
          })
          .where(eq(schema.pages.id, p.id));
        done++;
        ctx.log(`${done}/${batch.length} ${p.path}: ${a ? a.score : "error"}`);
      }),
    );
  }

  // Titles and descriptions shared by several pages. Needs every audited page, not only this batch.
  const audited = await db
    .select()
    .from(schema.pages)
    .where(and(eq(schema.pages.siteId, site.id), isNotNull(schema.pages.auditedAt), isNotNull(schema.pages.seoScore)));
  const rows = audited.map((r) => ({ id: r.id, title: r.title, metaDescription: r.metaDescription, issues: r.seoIssues as AuditIssue[], score: r.seoScore ?? 0 }));
  applyDuplicateIssues(rows);
  for (const r of rows) await db.update(schema.pages).set({ seoIssues: r.issues, seoScore: r.score }).where(eq(schema.pages.id, r.id));

  const [left] = await db.select({ n: sql<number>`count(*)`.mapWith(Number) }).from(schema.pages).where(and(eq(schema.pages.siteId, site.id), isNull(schema.pages.auditedAt), ne(schema.pages.pageType, "archive")));
  const avg = rows.length ? Math.round(rows.reduce((n, r) => n + r.score, 0) / rows.length) : 0;
  const high = rows.reduce((n, r) => n + r.issues.filter((i) => i.severity === "high").length, 0);
  const readiness = await runAgentReadiness(ctx);
  const created = await createAuditTickets(ctx, ctx.config.schedule.auditTicketsMax);

  ctx.log(`Average score ${avg}/100. ${high} serious issue${high === 1 ? "" : "s"} across ${rows.length} pages.${left.n ? ` ${left.n} page${left.n === 1 ? "" : "s"} left for the next run.` : ""}`);
  return { audited: batch.length, totalAudited: rows.length, averageScore: avg, seriousIssues: high, remaining: left.n, agentReadiness: readiness.score, created };
}

/**
 * Turns the worst audited pages into tickets: technical problems go to a person, content problems wait in the backlog
 * (the user decides to write them, because writing costs credits). Pages that already have a ticket are skipped.
 */
async function createAuditTickets(ctx: AgentContext, max: number): Promise<number[]> {
  const { db, site } = ctx;
  if (max <= 0) return [];
  const work = await existingWork(ctx);
  const taken = new Set(work.filter((w) => w.targetUrl).map((w) => w.targetUrl!.replace(/\/+$/, "")));
  const candidates = await db
    .select()
    .from(schema.pages)
    .where(and(eq(schema.pages.siteId, site.id), sql`${schema.pages.seoScore} is not null`, sql`${schema.pages.seoScore} < 70`))
    .orderBy(sql`${schema.pages.impressions} desc`, sql`${schema.pages.seoScore} asc`)
    .limit(max * 4);

  const created: number[] = [];
  for (const p of candidates) {
    if (created.length >= max) break;
    if (taken.has(p.url.replace(/\/+$/, ""))) continue;
    const plan = classifyAuditFixes(p.seoIssues);
    if (!plan) continue;
    const number = await nextTicketNumber(db, site.id);
    const keyword = (p.h1 || p.title || p.path).slice(0, 120);
    await db.insert(schema.tickets).values({
      siteId: site.id,
      number,
      type: plan.type,
      source: "audit",
      status: plan.type === "technical" ? "needs_human" : "backlog",
      priority: plan.priority,
      title: `${plan.type === "technical" ? "Fix page problems" : "Improve on-page SEO"}: ${p.path}`.slice(0, 140),
      keyword,
      intent: "site_audit",
      targetUrl: p.url,
      evidence: { kind: "site_audit", score: p.seoScore, issues: p.seoIssues, reason: plan.reason },
      brief: plan.type === "technical" ? plan.brief : "",
    });
    taken.add(p.url.replace(/\/+$/, ""));
    created.push(number);
  }
  if (created.length) ctx.log(`Created ${created.length} ticket${created.length === 1 ? "" : "s"} from the audit: ${created.map((n) => `#${n}`).join(", ")}`);
  return created;
}
