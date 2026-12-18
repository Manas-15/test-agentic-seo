import "server-only";
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { schema } from "@/db";
import type { Article, Publication, Site, Ticket } from "@/db/schema";
import { decryptSecrets } from "@/lib/crypto";
import { withDefaults } from "@/lib/site-config";
import { WpError, assertPublicAddress, wpBase, wpPublish, type WpCreds } from "./wordpress";

// The common publishing service. A publisher takes a finished article and puts it on the customer's site.
// Today there is one (WordPress). Shopify, Astro and others plug in here: add the publisher, its settings and one case below.

export type PublishMode = "draft" | "publish";

/** The publisher a site uses, with its saved credentials. Null when articles are published by hand. */
export function publisherFor(site: Pick<Site, "cmsType" | "config" | "secrets">): { id: "wordpress"; creds: WpCreds} | null {
  if (site.cmsType !== "wordpress") return null;
  const config = withDefaults(site.config);
  const secrets = decryptSecrets(site.secrets);
  const creds = { url: config.cms.url ?? "", user: config.cms.user ?? "", appPassword: secrets.cms?.appPassword ?? "", mode: config.cms.authMode === "login" ? ("login" as const) : ("app" as const) };
  if (!creds.url || !creds.user || !creds.appPassword) return null;
  return { id: "wordpress", creds };
}

/** Pages a ticket replaces keep their address; a new article becomes a new post. */
const UPDATES_EXISTING = new Set(["refresh", "snippet", "internal_links"]);

/**
 * Sends the ticket's current article to the site's CMS and records the try in the publishing history.
 * Saving as a draft leaves the ticket in Ready. Publishing marks it Published with the live address.
 * Never throws for a CMS problem: a failed try is saved with its message and returned.
 */
export async function publishTicket(db: Db, input: { site: Site; ticket: Ticket; article: Article; mode: PublishMode }): Promise<Publication> {
  const { site, ticket, article, mode } = input;
  const publisher = publisherFor(site);
  if (!publisher) throw new Error("Publishing is not connected. Set it up in Settings > Publishing.");

  // Only one try at a time per ticket: a double click must not create two posts.
  const claimed = await db
    .update(schema.tickets)
    .set({ status: "publishing", updatedAt: new Date() })
    .where(and(eq(schema.tickets.id, ticket.id), eq(schema.tickets.status, "ready")))
    .returning({ id: schema.tickets.id });
  if (claimed.length === 0) throw new Error("This article is not ready to publish, or it is already being published.");

  const [row] = await db
    .insert(schema.publications)
    .values({ siteId: site.id, ticketId: ticket.id, articleId: article.id, articleVersion: article.version, target: publisher.id, mode })
    .returning();

  let result: Publication;
  try {
    assertPublicAddress(wpBase(publisher.creds.url), process.env.NODE_ENV === "production");
    const out = await wpPublish(publisher.creds, {
      article: {
        title: article.title,
        slug: article.slug,
        excerpt: article.excerpt,
        metaDescription: article.metaDescription,
        bodyMarkdown: article.bodyMarkdown,
        faq: article.faq,
        coverAssetId: article.images[0]?.assetId ?? null,
      },
      mode,
      existingUrl: UPDATES_EXISTING.has(ticket.type) && ticket.targetUrl ? ticket.targetUrl : null,
      // Only this site's own images can be sent.
      loadAsset: async (id) => {
        const [a] = await db.select().from(schema.assets).where(and(eq(schema.assets.id, id), eq(schema.assets.siteId, site.id))).limit(1);
        return a ? { mime: a.mime, data: Buffer.from(a.dataBase64, "base64"), alt: a.alt } : null;
      },
    });
    [result] = await db
      .update(schema.publications)
      .set({ status: "success", action: out.action, remoteId: out.remoteId, remoteUrl: out.url, editUrl: out.editUrl, notes: out.notes, finishedAt: new Date() })
      .where(eq(schema.publications.id, row.id))
      .returning();
    if (out.status === "published") {
      await db
        .update(schema.tickets)
        .set({ status: "published", publishedUrl: out.url, completedAt: new Date(), updatedAt: new Date(), lastError: null })
        .where(eq(schema.tickets.id, ticket.id));
    } else {
      await db.update(schema.tickets).set({ status: "ready", updatedAt: new Date() }).where(eq(schema.tickets.id, ticket.id));
    }
  } catch (e) {
    const message = e instanceof WpError ? e.message : `Publishing failed: ${(e as Error).message}`;
    [result] = await db.update(schema.publications).set({ status: "failed", error: message, finishedAt: new Date() }).where(eq(schema.publications.id, row.id)).returning();
    await db.update(schema.tickets).set({ status: "ready", updatedAt: new Date() }).where(eq(schema.tickets.id, ticket.id));
  }
  return result;
}
