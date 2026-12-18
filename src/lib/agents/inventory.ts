import { googleCredential } from "@/lib/integrations/google-credential";
import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { schema } from "@/db";
import { gscQuery, isoDate } from "@/lib/integrations/gsc";
import { pageConversions, type PageConversionRow } from "@/lib/integrations/posthog";
import { ga4PageConversions } from "@/lib/integrations/ga4";
import { guessPageType, readSitemap, urlPath } from "@/lib/integrations/sitemap";
import { isLocalHost, onSiteOrigin } from "@/lib/site-url";
import type { AgentContext } from "./context";

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export function hasGsc(ctx: AgentContext) {
  return Boolean(googleCredential(ctx.secrets) && ctx.config.gsc.property);
}
export function hasPosthog(ctx: AgentContext) {
  return Boolean(ctx.secrets.posthogApiKey && ctx.config.posthog.projectId && ctx.config.posthog.conversionEvent);
}
/** GA4 uses the same Google service account as Search Console. */
export function hasGa4(ctx: AgentContext) {
  return Boolean(googleCredential(ctx.secrets) && ctx.config.analytics.ga4PropertyId);
}
export function hasDataForSeo(ctx: AgentContext) {
  return Boolean(ctx.secrets.dataforseoLogin && ctx.secrets.dataforseoPassword);
}

/**
 * One row per path. Search Console lists www and non-www, trailing slashes and query strings separately, and they can
 * reduce to the same path. Postgres rejects an insert where two rows hit the same key, so merge them first.
 */
function mergeByPath<T extends { path: string; clicks?: number; impressions?: number }>(rows: T[]): T[] {
  const byPath = new Map<string, T>();
  for (const r of rows) {
    const cur = byPath.get(r.path);
    if (!cur) {
      byPath.set(r.path, { ...r });
      continue;
    }
    const best = { ...((r.impressions ?? 0) > (cur.impressions ?? 0) ? r : cur) };
    best.clicks = (cur.clicks ?? 0) + (r.clicks ?? 0);
    best.impressions = (cur.impressions ?? 0) + (r.impressions ?? 0);
    byPath.set(r.path, best);
  }
  return [...byPath.values()];
}

/**
 * Moves page addresses that point at localhost onto the site's own address: inventory rows, the page a prompt was mapped to,
 * and the page a ticket improves. Prompts keep their mapping from week to week, so a bad address would otherwise stay for good.
 */
export async function healLocalUrls(ctx: Pick<AgentContext, "db" | "site" | "log">) {
  const { db, site } = ctx;
  if (isLocalHost(new URL(site.siteUrl).hostname)) return;
  const fix = (u: string | null) => onSiteOrigin(site.siteUrl, u);
  const pages = await db.select({ id: schema.pages.id, url: schema.pages.url }).from(schema.pages).where(and(eq(schema.pages.siteId, site.id), sql`${schema.pages.url} ~* '^https?://(localhost|127\\.0\\.0\\.1|\\[::1\\])'`));
  for (const r of pages) await db.update(schema.pages).set({ url: onSiteOrigin(site.siteUrl, r.url) }).where(eq(schema.pages.id, r.id));
  const prompts = await db.select({ id: schema.aiPrompts.id, url: schema.aiPrompts.mappedUrl }).from(schema.aiPrompts).where(and(eq(schema.aiPrompts.siteId, site.id), sql`${schema.aiPrompts.mappedUrl} ~* '^https?://(localhost|127\\.0\\.0\\.1|\\[::1\\])'`));
  for (const r of prompts) await db.update(schema.aiPrompts).set({ mappedUrl: fix(r.url) }).where(eq(schema.aiPrompts.id, r.id));
  const tickets = await db.select({ id: schema.tickets.id, url: schema.tickets.targetUrl }).from(schema.tickets).where(and(eq(schema.tickets.siteId, site.id), sql`${schema.tickets.targetUrl} ~* '^https?://(localhost|127\\.0\\.0\\.1|\\[::1\\])'`));
  for (const r of tickets) await db.update(schema.tickets).set({ targetUrl: fix(r.url) }).where(eq(schema.tickets.id, r.id));
  const n = pages.length + prompts.length + tickets.length;
  if (n) ctx.log(`Moved ${n} page address(es) from localhost to ${new URL(site.siteUrl).origin}.`);
}

/**
 * Reads the site's sitemap and saves its URLs as the site's pages. Runs at onboarding, when the platform is detected and
 * in the full inventory sync, so the page list is ready before the audit creates tickets. Returns how many URLs it found.
 */
export async function saveSitemapPages(ctx: Pick<AgentContext, "db" | "site" | "log">): Promise<number> {
  const { db, site } = ctx;
  ctx.log(`Reading sitemap for ${site.siteUrl}`);
  const entries = (await readSitemap(site.siteUrl)).map((e) => ({ ...e, url: onSiteOrigin(site.siteUrl, e.url) }));
  ctx.log(`Sitemap: ${entries.length} URLs`);
  await healLocalUrls(ctx);
  for (const part of chunk(mergeByPath(entries.map((e) => ({ ...e, path: urlPath(e.url) }))), 200)) {
    await db
      .insert(schema.pages)
      .values(
        part.map((e) => ({
          siteId: site.id,
          url: e.url,
          path: urlPath(e.url),
          pageType: guessPageType(urlPath(e.url)),
          lastmod: e.lastmod ?? null,
        })),
      )
      .onConflictDoUpdate({
        target: [schema.pages.siteId, schema.pages.path],
        set: { url: sql`excluded.url`, lastmod: sql`excluded.lastmod`, updatedAt: new Date() },
      });
  }
  return entries.length;
}

/** Step 1 connection to the website: reads the sitemap and Search Console page metrics into the inventory. */
export async function syncInventory(ctx: AgentContext) {
  const { db, site } = ctx;
  const sitemapUrls = await saveSitemapPages(ctx);

  let gscPages = 0;
  if (hasGsc(ctx)) {
    ctx.log("Reading Search Console page metrics (last 28 days)");
    ctx.track("search_console", "google", 1, "pages");
    const rows = await gscQuery(googleCredential(ctx.secrets)!, ctx.config.gsc.property, {
      startDate: isoDate(31),
      endDate: isoDate(3),
      dimensions: ["page"],
      rowLimit: 5000,
    });
    gscPages = rows.length;
    for (const part of chunk(mergeByPath(rows.map((r) => ({ ...r, path: urlPath(r.keys[0]), clicks: r.clicks, impressions: r.impressions }))), 200)) {
      await db
        .insert(schema.pages)
        .values(
          part.map((r) => ({
            siteId: site.id,
            url: r.keys[0],
            path: urlPath(r.keys[0]),
            pageType: guessPageType(urlPath(r.keys[0])),
            clicks: Math.round(r.clicks),
            impressions: Math.round(r.impressions),
            ctr: r.ctr,
            position: r.position,
          })),
        )
        .onConflictDoUpdate({
          target: [schema.pages.siteId, schema.pages.path],
          set: {
            clicks: sql`excluded.clicks`,
            impressions: sql`excluded.impressions`,
            ctr: sql`excluded.ctr`,
            position: sql`excluded.position`,
            updatedAt: new Date(),
          },
        });
    }
  } else {
    ctx.log("Search Console is not connected. Skipped page metrics.");
  }
  return { sitemapUrls, gscPages };
}

/** Step 7: finds the pages that bring conversions, from PostHog. */
export async function syncConversions(ctx: AgentContext) {
  const { db, site } = ctx;
  const provider = ctx.config.analytics.provider;
  let rows: PageConversionRow[];
  if (provider === "ga4" && hasGa4(ctx)) {
    const ev = ctx.config.analytics.ga4ConversionEvent;
    ctx.log(`Reading Google Analytics 4 key events${ev ? ` for "${ev}"` : ""}`);
    rows = await ga4PageConversions(googleCredential(ctx.secrets)!, ctx.config.analytics.ga4PropertyId, ev);
    ctx.track("analytics", "ga4", ev ? 2 : 1);
  } else if (provider === "posthog" && hasPosthog(ctx)) {
    ctx.log(`Reading PostHog conversions for event "${ctx.config.posthog.conversionEvent}"`);
    rows = await pageConversions(
      { host: ctx.config.posthog.host, projectId: ctx.config.posthog.projectId, apiKey: ctx.secrets.posthogApiKey! },
      ctx.config.posthog.conversionEvent,
    );
    ctx.track("analytics", "posthog", 1);
  } else {
    ctx.log(`Analytics (${provider === "ga4" ? "Google Analytics 4" : provider === "posthog" ? "PostHog" : "none"}) is not connected. Skipped conversions.`);
    return { pages: 0, totalConvertingSessions: 0 };
  }
  const origin = new URL(site.siteUrl).origin;
  await db.update(schema.pages).set({ conversions: 0, pageviews: 0 }).where(eq(schema.pages.siteId, site.id));
  for (const part of chunk(rows, 200)) {
    await db
      .insert(schema.pages)
      .values(
        part.map((r) => {
          const path = r.path.replace(/\/+$/, "") || "/";
          return {
            siteId: site.id,
            url: `${origin}${path}`,
            path,
            pageType: guessPageType(path),
            pageviews: r.pageviews,
            conversions: r.convertingSessions,
          };
        }),
      )
      .onConflictDoUpdate({
        target: [schema.pages.siteId, schema.pages.path],
        set: { pageviews: sql`excluded.pageviews`, conversions: sql`excluded.conversions`, updatedAt: new Date() },
      });
  }
  const top = rows.filter((r) => r.convertingSessions > 0).slice(0, 10);
  const total = rows.reduce((n, r) => n + r.convertingSessions, 0);
  const summary = top.length
    ? `Top converting pages (30 days): ${top.map((t) => `${t.path} (${t.convertingSessions})`).join(", ")}`
    : "No page had a converting session in the last 30 days.";
  await db.insert(schema.reports).values({ siteId: site.id, kind: "conversions", summary, data: { rows: rows.slice(0, 100) } });
  await db.update(schema.sites).set({ lastConversionsAt: new Date() }).where(and(eq(schema.sites.id, site.id)));
  ctx.log(summary);
  return { pages: rows.length, totalConvertingSessions: total };
}
