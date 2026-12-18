"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireSite } from "@/lib/auth";
import { publishTicket, publisherFor, type PublishMode } from "@/lib/publishers";
import type { FormState } from "@/app/actions";

/**
 * Sends the ticket's approved article to the site's CMS, as a draft or live.
 * Only a ticket in Ready can be sent, which means its newest draft passed QA.
 * The answer is returned (not thrown), so the person sees the real reason when something fails.
 */
export async function publishTicketAction(siteId: string, ticketId: string, mode: PublishMode): Promise<FormState> {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const [ticket] = await db.select().from(schema.tickets).where(and(eq(schema.tickets.id, ticketId), eq(schema.tickets.siteId, site.id))).limit(1);
  if (!ticket) return { message: "Article not found." };
  if (ticket.status !== "ready") return { message: "Only an article in Ready can be sent. Wait for it to pass QA." };
  if (!ticket.currentArticleId) return { message: "This ticket has no draft yet." };
  if (!publisherFor(site)) return { message: "Publishing is not connected. Set it up in Settings > Publishing." };
  const [article] = await db.select().from(schema.articles).where(eq(schema.articles.id, ticket.currentArticleId)).limit(1);
  if (!article) return { message: "The draft was not found." };

  try {
    const pub = await publishTicket(db, { site, ticket, article, mode });
    revalidatePath(`/sites/${siteId}`, "layout");
    if (pub.status === "failed") return { message: pub.error ?? "Publishing failed." };
    const where = pub.remoteUrl ? ` ${pub.remoteUrl}` : "";
    return {
      ok: true,
      message:
        pub.mode === "draft"
          ? "Saved as a draft in WordPress. Open it there to check it, then publish it from WordPress or come back and click Review and publish."
          : `${pub.action === "updated" ? "Updated" : "Published"}.${where}`,
    };
  } catch (e) {
    return { message: (e as Error).message };
  }
}
