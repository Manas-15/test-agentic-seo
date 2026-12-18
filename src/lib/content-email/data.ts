import "server-only";
import { and, asc, eq, gte, inArray, max } from "drizzle-orm";
import type { Db } from "@/db";
import { schema } from "@/db";
import { liveContentImpact, type LiveItem } from "@/lib/prompt-library";
import { daysAgo } from "@/lib/time";
import { clickWeeks, summarizeAiAnswers, type AiSiteSummary } from "./summary";

// Loads what the three content emails show, for one account. Each function returns only the sites that have something to
// say, so an email with nothing in it is never built.

export type ReadyItem = { siteId: string; siteName: string; manual: boolean; id: string; number: number; title: string; href: string };

/** Articles that passed QA and are still waiting to be published, across the account's sites. */
export async function readyItems(db: Db, userId: string): Promise<ReadyItem[]> {
  const rows = await db
    .select({
      siteId: schema.sites.id,
      siteName: schema.sites.name,
      cmsType: schema.sites.cmsType,
      id: schema.tickets.id,
      number: schema.tickets.number,
      title: schema.tickets.title,
    })
    .from(schema.tickets)
    .innerJoin(schema.sites, eq(schema.sites.id, schema.tickets.siteId))
    .where(and(eq(schema.sites.ownerId, userId), eq(schema.tickets.status, "ready")))
    .orderBy(asc(schema.sites.name), asc(schema.tickets.number));
  return rows.map((r) => ({
    siteId: r.siteId,
    siteName: r.siteName,
    manual: r.cmsType === "manual",
    id: r.id,
    number: r.number,
    title: r.title,
    href: `/sites/${r.siteId}/tickets/${r.id}`,
  }));
}

export type AiSiteReport = { id: string; name: string; href: string; summary: AiSiteSummary };

/** Each site's AI answers for the last two weeks. Sites with no runs in either week are left out. */
export async function aiAnswerReports(db: Db, userId: string, now = new Date()): Promise<AiSiteReport[]> {
  const sites = await db
    .select({ id: schema.sites.id, name: schema.sites.name })
    .from(schema.sites)
    .where(eq(schema.sites.ownerId, userId))
    .orderBy(asc(schema.sites.name));
  if (!sites.length) return [];

  const since = daysAgo(14);
  const checks = await db
    .select()
    .from(schema.aiPromptChecks)
    .where(and(inArray(schema.aiPromptChecks.siteId, sites.map((s) => s.id)), gte(schema.aiPromptChecks.createdAt, since)));
  const prompts = await db
    .select()
    .from(schema.aiPrompts)
    .where(and(inArray(schema.aiPrompts.siteId, sites.map((s) => s.id)), eq(schema.aiPrompts.active, true)));

  const reports: AiSiteReport[] = [];
  for (const site of sites) {
    const summary = summarizeAiAnswers(
      checks.filter((c) => c.siteId === site.id),
      prompts.filter((p) => p.siteId === site.id),
      now,
    );
    if (summary.runs === 0 && summary.prevRuns === 0) continue;
    reports.push({ id: site.id, name: site.name, href: `/sites/${site.id}/insights`, summary });
  }
  return reports;
}

export type ImpactItem = {
  id: string;
  number: number;
  title: string;
  href: string;
  liveAt: Date;
  /** Google clicks in the last 7 days and the 7 before. Null when the page has no Search Console match yet. */
  clicks: number | null;
  prevClicks: number | null;
  aiShowing: number;
  aiChecked: number;
};

export type ImpactSiteReport = {
  id: string;
  name: string;
  href: string;
  /** False when the site has no Search Console data, so no Google clicks are shown. */
  searchConnected: boolean;
  clicks: number | null;
  prevClicks: number | null;
  items: ImpactItem[];
};

function toItem(siteId: string, live: LiveItem, clicks: number | null, prevClicks: number | null): ImpactItem {
  const checked = live.prompts.filter((p) => p.status !== "waiting");
  return {
    id: live.id,
    number: live.number,
    title: live.title,
    href: `/sites/${siteId}/tickets/${live.id}`,
    liveAt: live.liveAt,
    clicks,
    prevClicks,
    aiShowing: live.prompts.filter((p) => p.status === "showing").length,
    aiChecked: checked.length,
  };
}

/** Each site's published articles: Google clicks and AI answers since they went live. Sites with nothing published are left out. */
export async function impactReports(db: Db, userId: string): Promise<ImpactSiteReport[]> {
  const sites = await db
    .select({ id: schema.sites.id, name: schema.sites.name })
    .from(schema.sites)
    .where(eq(schema.sites.ownerId, userId))
    .orderBy(asc(schema.sites.name));

  const reports: ImpactSiteReport[] = [];
  for (const site of sites) {
    const live = await liveContentImpact(db, site.id);
    if (!live.length) continue;

    const [last] = await db
      .select({ d: max(schema.gscDaily.date) })
      .from(schema.gscDaily)
      .where(and(eq(schema.gscDaily.siteId, site.id), eq(schema.gscDaily.page, "")));
    const lastDay = last?.d ?? null;

    const urls = live.map((l) => l.publishedUrl).filter((u): u is string => Boolean(u));
    let perPage = { cur: new Map<string, number>(), prev: new Map<string, number>() };
    if (lastDay && urls.length) {
      const rows = await db
        .select({ page: schema.gscDaily.page, date: schema.gscDaily.date, clicks: schema.gscDaily.clicks })
        .from(schema.gscDaily)
        .where(and(eq(schema.gscDaily.siteId, site.id), inArray(schema.gscDaily.page, urls), gte(schema.gscDaily.date, daysAgo(21).toISOString().slice(0, 10))));
      perPage = clickWeeks(rows, lastDay);
    }

    const items = live.map((l) => {
      // Clicks are known only when the site has Search Console data and the article has a live URL.
      const url = lastDay ? l.publishedUrl : null;
      return toItem(site.id, l, url ? (perPage.cur.get(url) ?? 0) : null, url ? (perPage.prev.get(url) ?? 0) : null);
    });
    const sum = (f: (i: ImpactItem) => number | null) => (lastDay ? items.reduce((n, i) => n + (f(i) ?? 0), 0) : null);
    reports.push({
      id: site.id,
      name: site.name,
      href: `/sites/${site.id}/impact`,
      searchConnected: Boolean(lastDay),
      clicks: sum((i) => i.clicks),
      prevClicks: sum((i) => i.prevClicks),
      items,
    });
  }
  return reports;
}
