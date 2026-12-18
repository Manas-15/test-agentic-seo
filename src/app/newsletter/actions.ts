"use server";

import { redirect } from "next/navigation";
import { and, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { randomToken, sha256 } from "@/lib/crypto";
import { emailConfigured, sendMail } from "@/lib/email";
import { brandedEmail } from "@/lib/branded-email";
import { MARKETING_URL } from "@/lib/company";
import { verifyRecaptcha } from "@/lib/recaptcha";
import { readNewsletterUnsubscribeToken } from "@/lib/newsletter";
import { notifyAdmins } from "@/lib/admin-notice";

export type NewsletterState = { ok?: boolean; message?: string } | null;

const LINK_DAYS = 7;
const CHECK_INBOX = "Check your inbox. Click the link in the email to confirm your subscription.";

/**
 * Newsletter sign-up with double opt-in. The address is stored unconfirmed and gets an email with a link.
 * Only a click on that link confirms it, so nobody is added by someone else typing their address.
 */
export async function subscribeAction(_: NewsletterState, fd: FormData): Promise<NewsletterState> {
  const parsed = z.email("Enter a valid email").safeParse(String(fd.get("email") ?? "").trim().toLowerCase());
  if (!parsed.success) return { message: parsed.error.issues[0].message };

  const captcha = await verifyRecaptcha(fd.get("recaptchaToken"), "newsletter");
  if (captcha) return { message: captcha };

  const email = parsed.data;
  const db = await getDb();
  const [existing] = await db
    .select({ id: schema.newsletterSubscribers.id, confirmedAt: schema.newsletterSubscribers.confirmedAt })
    .from(schema.newsletterSubscribers)
    .where(eq(schema.newsletterSubscribers.email, email))
    .limit(1);
  if (existing?.confirmedAt) return { ok: true, message: "You are already subscribed. Thank you." };

  // A new token each time, so an older link stops working once a fresh one is sent.
  const token = randomToken(32);
  const pending = {
    confirmTokenHash: sha256(token),
    confirmExpiresAt: new Date(Date.now() + LINK_DAYS * 86_400_000),
  };
  if (existing) {
    await db.update(schema.newsletterSubscribers).set(pending).where(eq(schema.newsletterSubscribers.id, existing.id));
  } else {
    await db.insert(schema.newsletterSubscribers).values({ email, ...pending });
  }

  const link = `${MARKETING_URL}/newsletter/confirm?token=${token}`;
  if (emailConfigured()) {
    try {
      await sendMail(
        brandedEmail({
          to: email,
          subject: "Confirm your AgenticSEO newsletter",
          heading: "Confirm your newsletter subscription",
          paragraphs: ["Confirm your subscription to the AgenticSEO blog newsletter. We use this address only for that newsletter."],
          button: { label: "Confirm subscription", href: link },
          footer: [`The link works for ${LINK_DAYS} days. If you did not sign up, ignore this email and you will not be added.`],
        }),
      );
    } catch (e) {
      console.error("[newsletter] could not send the confirmation email", e);
      return { message: "We could not send the confirmation email. Try again in a moment." };
    }
    return { ok: true, message: CHECK_INBOX };
  }
  // No email provider yet: show the link on screen, in development only.
  if (process.env.NODE_ENV !== "production") return { ok: true, message: `Email is not set up here. Dev confirmation link: ${link}` };
  return { message: "Newsletter email is not set up yet. Contact support." };
}

/** Called by the confirm page's button. Marks the address confirmed if the token is valid and not expired. */
export async function confirmNewsletterAction(fd: FormData) {
  const token = String(fd.get("token") ?? "");
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(token)) redirect("/newsletter/confirm?status=invalid");

  const db = await getDb();
  const [row] = await db
    .update(schema.newsletterSubscribers)
    .set({ confirmedAt: new Date(), confirmTokenHash: null, confirmExpiresAt: null })
    .where(and(eq(schema.newsletterSubscribers.confirmTokenHash, sha256(token)), gt(schema.newsletterSubscribers.confirmExpiresAt, new Date())))
    .returning({ id: schema.newsletterSubscribers.id, email: schema.newsletterSubscribers.email });
  if (!row) redirect("/newsletter/confirm?status=expired");
  await notifyAdmins({
    subject: "New newsletter subscriber",
    heading: "New newsletter subscriber",
    paragraphs: [`${row.email} confirmed their subscription to the AgenticSEO newsletter, at ${new Date().toISOString()}.`],
  });
  redirect("/newsletter/confirm?status=done");
}

/** Called by the unsubscribe page's button. Takes the address off the list until it confirms again. */
export async function unsubscribeNewsletterAction(fd: FormData) {
  const id = readNewsletterUnsubscribeToken(String(fd.get("token") ?? ""));
  if (!id) redirect("/newsletter/unsubscribe?status=invalid");
  const db = await getDb();
  const [row] = await db
    .update(schema.newsletterSubscribers)
    .set({ confirmedAt: null, unsubscribedAt: new Date() })
    .where(eq(schema.newsletterSubscribers.id, id))
    .returning({ id: schema.newsletterSubscribers.id });
  if (!row) redirect("/newsletter/unsubscribe?status=invalid");
  redirect("/newsletter/unsubscribe?status=done");
}
