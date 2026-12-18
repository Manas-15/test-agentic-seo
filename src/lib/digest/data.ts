import "server-only";
import { and, asc, desc, eq, gte, inArray, isNotNull, max, sql, sum } from "drizzle-orm";
import type { Db } from "@/db";
import { schema } from "@/db";
import { periods, type Period } from "@/lib/performance";
import { withDefaults } from "@/lib/site-config";

// Facts for the account digest, read from the tables the app already fills: Search Console (gsc_daily), analytics
// (pages), the content board (tickets, review_notes) and AI prompts (ai_prompts).
// Nothing here is estimated. A number the app does not have is null, and the email says "not enough data yet".

export type Change = {
  /** The value over the last 7 days. */
  value: number;
  /** The value over the 7 days before, or null when the app does not have a full week of it. */
  previous: number | null;
  /** Change against the previous week as a share (0.12 = up 12%). Null when there is no comparison. */
  changePct: number | null;
};

export type DigestSite = {
  id: string;
  name: string;
  href: string;
  /** The last day with Search Console data, YYYY-MM-DD. Null when there is none. */
  searchDay: string | null;
  searchConnected: boolean;
  clicks: Change | null;
  impressions: Change | null;
  analytics: { provider: string; conversions: number; pageviews: number | null; syncedAt: Date } | null;
  publishedThisWeek: number;
  /** Open tickets by what the board calls them. */
  board: { toDo: number; inProgress: number; ready: number; needsHuman: number; published: number };
  nextUp: { id: string; title: string; number: number; href: string }[];
};

export type DigestPrompt = {
  id: string;
  prompt: string;
  siteName: string;
  /** Monthly demand as the app estimated it, or null. */
  demand: number;
  /** Where the number comes from, as the app labels it: "Google monthly searches" or "Search Console impressions (28 days)". */
  demandSource: string;
  href: string;
};

export type DigestAction = { siteName: string; title: string; reason: string; href: string };

export type DigestData = {
  sites: DigestSite[];
  prompts: DigestPrompt[];
  actions: DigestAction[];
  generatedAt: Date;
};

/** A full week of Search Console days before the comparison counts. */
const FULL_WEEK = 7;
const NEXT_UP = 3;
const TOP_PROMPTS = 5;
const MAX_ACTIONS = 12;

const pct = (cur: number, prev: number) => (prev > 0 ? (cur - prev) / prev : null);

function change(cur: Period, prev: Period | null, hasPrev: boolean, metric: "clicks" | "impressions"): Change {
  const value = cur[metric];
  if (!hasPrev || !prev) return { value, previous: null, changePct: null };
  return { value, previous: prev[metric], changePct: pct(value, prev[metric]) };
}

/** What the account owner should see in this week's digest, across all of their sites. */
export async function buildDigestData(db: Db, userId: string, now = new Date()): Promise<DigestData> {
  const sites = await db
    .select({ id: schema.sites.id, name: schema.sites.name, config: schema.sites.config, cmsType: schema.sites.cmsType })
    .from(schema.sites)
    .where(eq(schema.sites.ownerId, userId))
    .orderBy(asc(schema.sites.name));
  const siteIds = sites.map((s) => s.id);
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);

  const digestSites: DigestSite[] = [];
  const nameOf = new Map(sites.map((s) => [s.id, s.name]));

  for (const site of sites) {
    const cfg = withDefaults(site.config);
    const href = `/sites/${site.id}`;

    // Search Console: the site total per day (page = "").
    const [last] = await db
      .select({ d: max(schema.gscDaily.date) })
      .from(schema.gscDaily)
      .where(and(eq(schema.gscDaily.siteId, site.id), eq(schema.gscDaily.page, "")));
    const searchDay = last?.d ?? null;
    let clicks: Change | null = null;
    let impressions: Change | null = null;
    if (searchDay) {
      const { cur, prev } = periods(searchDay, "week");
      const rows = await db
        .select({ date: schema.gscDaily.date, clicks: schema.gscDaily.clicks, impressions: schema.gscDaily.impressions, position: schema.gscDaily.position })
        .from(schema.gscDaily)
        .where(and(eq(schema.gscDaily.siteId, site.id), eq(schema.gscDaily.page, ""), gte(schema.gscDaily.date, prev.start)));
      const inRange = (d: string, r: { start: string; end: string }) => d >= r.start && d <= r.end;
      const curRows = rows.filter((r) => inRange(r.date, cur));
      const prevRows = rows.filter((r) => inRange(r.date, prev));
      const toPeriod = (rs: typeof rows): Period => {
        const c = rs.reduce((n, r) => n + r.clicks, 0);
        const i = rs.reduce((n, r) => n + r.impressions, 0);
        const w = rs.reduce((n, r) => n + (r.position ?? 0) * r.impressions, 0);
        return { clicks: c, impressions: i, ctr: i ? c / i : 0, position: i ? w / i : null };
      };
      const curP = toPeriod(curRows);
      const prevP = toPeriod(prevRows);
      const hasPrev = prevRows.length >= FULL_WEEK;
      clicks = change(curP, prevP, hasPrev, "clicks");
      impressions = change(curP, prevP, hasPrev, "impressions");
    }

    // Analytics: the latest sync of the per-page numbers. The app keeps no history of them, so there is no week-over-week.
    const [an] = await db
      .select({
        pageviews: sum(schema.pages.pageviews),
        conversions: sum(schema.pages.conversions),
        syncedAt: max(schema.pages.updatedAt),
        n: sql<number>`count(*)::int`,
      })
      .from(schema.pages)
      .where(eq(schema.pages.siteId, site.id));
    const analytics =
      cfg.analytics.provider !== "none" && an && Number(an.n) > 0 && an.syncedAt
        ? {
            provider: cfg.analytics.provider === "ga4" ? "Google Analytics" : cfg.analytics.provider === "posthog" ? "PostHog" : "analytics",
            conversions: Number(an.conversions ?? 0),
            pageviews: cfg.analytics.provider === "ga4" ? Number(an.pageviews ?? 0) : null,
            syncedAt: new Date(an.syncedAt),
          }
        : null;

    // The board: open tickets by status, what was published this week, and what is next.
    const counts = await db
      .select({ status: schema.tickets.status, n: sql<number>`count(*)::int` })
      .from(schema.tickets)
      .where(eq(schema.tickets.siteId, site.id))
      .groupBy(schema.tickets.status);
    const byStatus = new Map(counts.map((c) => [c.status, Number(c.n)]));
    const [pubWeek] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.tickets)
      .where(and(eq(schema.tickets.siteId, site.id), eq(schema.tickets.status, "published"), gte(schema.tickets.completedAt, weekAgo)));

    const next = await db
      .select({ id: schema.tickets.id, number: schema.tickets.number, title: schema.tickets.title })
      .from(schema.tickets)
      .where(and(eq(schema.tickets.siteId, site.id), inArray(schema.tickets.status, ["rewrite", "todo"])))
      .orderBy(asc(schema.tickets.priority), desc(schema.tickets.score), asc(schema.tickets.createdAt))
      .limit(NEXT_UP);

    digestSites.push({
      id: site.id,
      name: site.name,
      href,
      searchDay,
      searchConnected: Boolean(cfg.gsc.property),
      clicks,
      impressions,
      analytics,
      publishedThisWeek: Number(pubWeek?.n ?? 0),
      board: {
        toDo: (byStatus.get("todo") ?? 0) + (byStatus.get("backlog") ?? 0),
        inProgress: (["writing", "qa", "rewrite", "publishing"] as const).reduce((n, s) => n + (byStatus.get(s) ?? 0), 0),
        ready: byStatus.get("ready") ?? 0,
        needsHuman: byStatus.get("needs_human") ?? 0,
        published: byStatus.get("published") ?? 0,
      },
      nextUp: next.map((t) => ({ id: t.id, number: t.number, title: t.title, href: `/sites/${site.id}/tickets/${t.id}` })),
    });
  }

  // The prompts with the largest demand, across the account's sites.
  const prompts: DigestPrompt[] = siteIds.length
    ? (
        await db
          .select({ id: schema.aiPrompts.id, prompt: schema.aiPrompts.prompt, siteId: schema.aiPrompts.siteId, demand: schema.aiPrompts.demand, demandSource: schema.aiPrompts.demandSource })
          .from(schema.aiPrompts)
          .where(and(inArray(schema.aiPrompts.siteId, siteIds), eq(schema.aiPrompts.active, true), isNotNull(schema.aiPrompts.demand)))
          .orderBy(desc(schema.aiPrompts.demand))
          .limit(TOP_PROMPTS)
      ).map((p) => ({
        id: p.id,
        prompt: p.prompt,
        siteName: nameOf.get(p.siteId) ?? "",
        demand: p.demand ?? 0,
        demandSource: p.demandSource,
        href: `/sites/${p.siteId}/insights`,
      }))
    : [];

  // Anything that waits on the owner: tickets the writer could not finish, ready tickets on a manual site, open review
  // notes, and social drafts that need approval or an edit.
  const actions: DigestAction[] = [];
  if (siteIds.length) {
    const flagged = await db
      .select({ siteId: schema.tickets.siteId, id: schema.tickets.id, number: schema.tickets.number, title: schema.tickets.title, status: schema.tickets.status })
      .from(schema.tickets)
      .where(and(inArray(schema.tickets.siteId, siteIds), inArray(schema.tickets.status, ["needs_human", "ready"])))
      .orderBy(asc(schema.tickets.siteId), desc(schema.tickets.updatedAt));
    const manual = new Set(sites.filter((s) => s.cmsType === "manual").map((s) => s.id));
    for (const t of flagged) {
      if (t.status === "needs_human") {
        actions.push({ siteName: nameOf.get(t.siteId) ?? "", title: `#${t.number} ${t.title}`, reason: "The writer could not finish this. Read its QA notes and decide what to do.", href: `/sites/${t.siteId}/tickets/${t.id}` });
      } else if (manual.has(t.siteId)) {
        actions.push({ siteName: nameOf.get(t.siteId) ?? "", title: `#${t.number} ${t.title}`, reason: "Passed QA and is not live yet. Publish it on your site, then add the live URL on the ticket.", href: `/sites/${t.siteId}/tickets/${t.id}` });
      }
    }

    const notes = await db
      .select({ siteId: schema.reviewNotes.siteId, ticketId: schema.reviewNotes.ticketId, n: sql<number>`count(*)::int` })
      .from(schema.reviewNotes)
      .where(and(inArray(schema.reviewNotes.siteId, siteIds), eq(schema.reviewNotes.status, "open")))
      .groupBy(schema.reviewNotes.siteId, schema.reviewNotes.ticketId);
    if (notes.length) {
      const tix = await db
        .select({ id: schema.tickets.id, number: schema.tickets.number, title: schema.tickets.title })
        .from(schema.tickets)
        .where(inArray(schema.tickets.id, notes.map((n) => n.ticketId)));
      const tixById = new Map(tix.map((t) => [t.id, t]));
      for (const n of notes) {
        const t = tixById.get(n.ticketId);
        if (!t) continue;
        actions.push({
          siteName: nameOf.get(n.siteId) ?? "",
          title: `#${t.number} ${t.title}`,
          reason: `${Number(n.n)} open review ${Number(n.n) === 1 ? "note" : "notes"} to answer or resolve.`,
          href: `/sites/${n.siteId}/tickets/${t.id}`,
        });
      }
    }

  }

  return { sites: digestSites, prompts, actions: actions.slice(0, MAX_ACTIONS), generatedAt: now };
}
