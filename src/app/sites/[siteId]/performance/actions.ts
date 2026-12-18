"use server";

import { googleCredential } from "@/lib/integrations/google-credential";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { requireSite } from "@/lib/auth";
import { decryptSecrets } from "@/lib/crypto";
import { findOpenTicketForUrl, nextTicketNumber, OPEN_STATUSES } from "@/lib/agents/context";
import { gscQuery, isoDate } from "@/lib/integrations/gsc";
import { normalizeKw } from "@/lib/seo/keyword-gap";
import { withDefaults } from "@/lib/site-config";
import { and, eq, inArray } from "drizzle-orm";
import type { Site } from "@/db/schema";

/** The page's last path part as words, for when there is no query to use. */
function slugWords(page: string) {
  const last = new URL(page).pathname.split("/").filter(Boolean).pop() ?? "";
  return decodeURIComponent(last).replace(/[-_]+/g, " ").trim() || page;
}

/** The query that brought the most impressions to this page in the last 28 days, if Search Console can tell us. */
async function topQueryFor(site: Site, page: string): Promise<string | null> {
  const secrets = decryptSecrets(site.secrets);
  const config = withDefaults(site.config);
  const credential = googleCredential(secrets);
  if (!credential || !config.gsc.property) return null;
  const rows = await gscQuery(credential, config.gsc.property, {
    startDate: isoDate(30),
    endDate: isoDate(3),
    dimensions: ["query", "page"],
    rowLimit: 10000,
  });
  const best = rows
    .filter((r) => r.keys[1] === page)
    .sort((a, b) => b.impressions - a.impressions)[0];
  return best?.keys[0] ?? null;
}

/** Makes a refresh ticket for a page that went down. The keyword is its top search query, or the page's path when Search Console has none. */
export async function createRefreshTicketAction(siteId: string, page: string, reason: string) {
  const { site } = await requireSite(siteId);
  const db = await getDb();

  const samePage = await findOpenTicketForUrl(db, site.id, page);
  if (samePage) throw new Error(`This page already has ticket #${samePage.number}.`);

  const keyword = (await topQueryFor(site, page).catch(() => null)) ?? slugWords(page);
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
    type: "refresh",
    source: "manual",
    status: "backlog",
    priority: 2,
    title: `Refresh: ${keyword}`.slice(0, 140),
    keyword,
    intent: "",
    targetUrl: page,
    evidence: { kind: "performance_drop", reason },
    brief: "",
  });
  revalidatePath(`/sites/${siteId}`, "layout");
  revalidatePath(`/sites/${siteId}/performance`);
}
