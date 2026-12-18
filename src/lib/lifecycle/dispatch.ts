import "server-only";
import { and, asc, eq, lte } from "drizzle-orm";
import type { Db } from "@/db";
import { schema } from "@/db";
import { notificationPrefs } from "@/lib/notification-kinds";
import { buildDigestData } from "@/lib/digest/data";
import { digestFrequency } from "@/lib/digest/schedule";
import { renderDigest } from "@/lib/digest/render";
import { buildContentEmail } from "@/lib/content-email/build";
import { CONTENT_EMAILS } from "@/lib/content-email/schedule";
import { lifecycleMode } from "./config";
import { renderEmail } from "./render";
import { stepByKey } from "./sequence";
import { transportFor, type MailTransport } from "./transport";
import type { EmailSend } from "@/db/schema";
import type { MailMessage } from "@/lib/email";

// Called by the scheduler tick (once a minute). Sends every step that is due, then records it, so it never goes twice.

const BATCH = 20;
/** A tip that is this late (the server was off, or sending was off) is skipped, not sent out of time. */
const TIP_LATE_MS = 36 * 3600_000;
const MAX_ATTEMPTS = 3;
const RETRY_MS = 15 * 60_000;

/** Sends the due onboarding emails. Does nothing when LIFECYCLE_EMAIL_MODE is off. */
export async function sendDueLifecycleEmails(db: Db, now = new Date()) {
  const mode = lifecycleMode();
  const transport = transportFor(mode);
  if (!transport) return;

  const due = await db
    .select()
    .from(schema.emailSends)
    .where(and(eq(schema.emailSends.status, "pending"), lte(schema.emailSends.dueAt, now)))
    .orderBy(asc(schema.emailSends.dueAt))
    .limit(BATCH);

  for (const row of due) {
    // Claim the row first. A row another run already took (status no longer "pending") is left alone.
    const [claimed] = await db
      .update(schema.emailSends)
      .set({ status: "sending" })
      .where(and(eq(schema.emailSends.id, row.id), eq(schema.emailSends.status, "pending")))
      .returning({ id: schema.emailSends.id });
    if (!claimed) continue;
    await sendOne(db, row, transport, now).catch((err) => console.error("[lifecycle] could not send", row.step, err));
  }
}

async function sendOne(db: Db, row: EmailSend, transport: MailTransport, now: Date) {
  const email = stepByKey(row.step);
  const [user] = await db
    .select({ email: schema.users.email, plan: schema.users.plan, disabled: schema.users.disabled, notifications: schema.users.notifications })
    .from(schema.users)
    .where(eq(schema.users.id, row.userId))
    .limit(1);

  const hold = async (status: "suppressed" | "skipped", error: string) => {
    await db.update(schema.emailSends).set({ status, error }).where(eq(schema.emailSends.id, row.id));
  };

  if (row.kind === "digest") {
    if (!user || user.disabled) return hold("suppressed", "The account is gone or disabled");
    if (!notificationPrefs(user.notifications).digest) return hold("suppressed", "The account turned the digest off");
    return deliver(db, row, transport, now, async () => {
      const data = await buildDigestData(db, row.userId, now);
      return renderDigest(data, { to: user.email, token: row.token, frequency: digestFrequency(user.notifications) });
    });
  }

  if (row.kind === "ready" || row.kind === "ai-answers" || row.kind === "impact") {
    if (!user || user.disabled) return hold("suppressed", "The account is gone or disabled");
    if (!notificationPrefs(user.notifications)[CONTENT_EMAILS[row.kind].pref]) return hold("suppressed", "The account turned this email off");
    return deliver(db, row, transport, now, () => buildContentEmail(db, row, user.email, now));
  }

  if (!email) return hold("suppressed", "This step is no longer in the sequence");
  if (!user || user.disabled) return hold("suppressed", "The account is gone or disabled");
  if (email.kind === "tips") {
    if (!notificationPrefs(user.notifications).tips) return hold("suppressed", "The account turned the tips off");
    if (user.plan !== "free") return hold("suppressed", "The account is no longer on the Free plan");
    if (now.getTime() - row.dueAt.getTime() > TIP_LATE_MS) return hold("skipped", "Due more than 36 hours ago, so not sent late");
  }

  return deliver(db, row, transport, now, async () => renderEmail(email, { to: user.email, token: row.token }));
}

/**
 * Builds the message, sends it, and records the result. A failure is retried later, up to MAX_ATTEMPTS.
 * A builder that returns null has nothing to report, so the row is skipped and nothing is sent.
 */
async function deliver(db: Db, row: EmailSend, transport: MailTransport, now: Date, build: () => Promise<MailMessage | null>) {
  try {
    const mail = await build();
    if (!mail) {
      await db.update(schema.emailSends).set({ status: "skipped", error: "Nothing to report this time" }).where(eq(schema.emailSends.id, row.id));
      return;
    }
    const { messageId } = await transport.send(mail);
    await db
      .update(schema.emailSends)
      .set({
        status: "sent",
        attempts: row.attempts + 1,
        toEmail: mail.to,
        subject: mail.subject,
        transport: transport.name,
        messageId: messageId ?? null,
        sentAt: new Date(),
        error: null,
      })
      .where(eq(schema.emailSends.id, row.id));
  } catch (err) {
    const attempts = row.attempts + 1;
    const error = (err as Error).message || String(err);
    // A failed send is tried again later, up to MAX_ATTEMPTS. After that it stays "failed" for the admin to see.
    await db
      .update(schema.emailSends)
      .set(
        attempts >= MAX_ATTEMPTS
          ? { status: "failed", attempts, error }
          : { status: "pending", attempts, error, dueAt: new Date(now.getTime() + RETRY_MS) },
      )
      .where(eq(schema.emailSends.id, row.id));
  }
}
