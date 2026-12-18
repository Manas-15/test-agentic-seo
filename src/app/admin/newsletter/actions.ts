"use server";

import { revalidatePath } from "next/cache";
import { eq, isNotNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { getPost, type BlogMeta, type Doc } from "@/lib/content";
import { company, MARKETING_URL } from "@/lib/company";
import { emailConfigured, sendMail } from "@/lib/email";
import { brandedEmail } from "@/lib/branded-email";
import { newsletterUnsubscribeLink } from "@/lib/newsletter";

export type IssueResult = { ok: boolean; message: string };

const CONCURRENCY = 5;

/**
 * The branded email for one issue. Each subscriber gets their own unsubscribe link (sent as a List-Unsubscribe header too).
 * A test send has no link, so it says the link is added per subscriber. The unsubscribe link and the postal address are required in commercial email.
 */
function issueEmail(post: Doc<BlogMeta>, to: string, unsubscribeHref: string | null) {
  return brandedEmail({
    to,
    subject: post.meta.title,
    heading: post.meta.title,
    paragraphs: [post.meta.description],
    button: { label: "Read the article", href: `${MARKETING_URL}/blog/${post.slug}` },
    footer: [
      "You get this because you confirmed a subscription to the AgenticSEO blog newsletter. We use your address only for it.",
      `${company.name}, ${company.address}`,
      ...(unsubscribeHref ? [] : ["(The unsubscribe link is added for each subscriber.)"]),
    ],
    footerLinks: unsubscribeHref ? [{ label: "Unsubscribe:", href: unsubscribeHref }] : [],
    ...(unsubscribeHref ? { headers: { "List-Unsubscribe": `<${unsubscribeHref}>` } } : {}),
  });
}

/** Runs `work` on every item, with at most `size` in flight at once. */
async function runPool<T>(items: T[], size: number, work: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) await work(items[next++]);
    }),
  );
}

/** Sends the issue to the admin's own address only. Nothing is recorded, so it can be sent as often as needed. */
export async function sendTestIssueAction(slug: string): Promise<IssueResult> {
  const admin = await requireAdmin();
  const post = getPost(slug);
  if (!post) return { ok: false, message: "That post was not found." };
  if (!emailConfigured()) return { ok: false, message: "Email is not set up. Set EMAIL_PROVIDER, its key and EMAIL_FROM first." };
  try {
    await sendMail(issueEmail(post, admin.email, null));
  } catch (e) {
    console.error("[newsletter] test issue failed", e);
    return { ok: false, message: "The test email could not be sent. Check the server log." };
  }
  return { ok: true, message: `Test sent to ${admin.email}.` };
}

/** Sends one blog post to every confirmed subscriber, once. Each email has that subscriber's own unsubscribe link. */
export async function sendIssueAction(slug: string): Promise<IssueResult> {
  await requireAdmin();
  const post = getPost(slug);
  if (!post) return { ok: false, message: "That post was not found." };
  if (!emailConfigured()) return { ok: false, message: "Email is not set up. Set EMAIL_PROVIDER, its key and EMAIL_FROM first." };

  const db = await getDb();
  const [already] = await db.select({ id: schema.newsletterIssues.id }).from(schema.newsletterIssues).where(eq(schema.newsletterIssues.slug, slug)).limit(1);
  if (already) return { ok: false, message: "This post was already sent as an issue." };

  const subscribers = await db
    .select({ id: schema.newsletterSubscribers.id, email: schema.newsletterSubscribers.email })
    .from(schema.newsletterSubscribers)
    .where(isNotNull(schema.newsletterSubscribers.confirmedAt));

  let sent = 0;
  let failed = 0;
  await runPool(subscribers, CONCURRENCY, async (s) => {
    const link = newsletterUnsubscribeLink(s.id);
    try {
      await sendMail(issueEmail(post, s.email, link));
      sent++;
    } catch (e) {
      failed++;
      console.error(`[newsletter] issue to one subscriber failed (${s.id})`, e);
    }
  });

  await db.insert(schema.newsletterIssues).values({ slug, title: post.meta.title, recipients: sent, failed });
  revalidatePath("/admin/newsletter");
  const noun = sent === 1 ? "subscriber" : "subscribers";
  return {
    ok: failed === 0,
    message: `Sent to ${sent} ${noun}.${failed ? ` ${failed} could not be sent. See the server log.` : ""}`,
  };
}
