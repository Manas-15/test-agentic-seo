import "server-only";
import { eq, inArray } from "drizzle-orm";
import type { Db } from "@/db";
import { schema } from "@/db";
import { randomToken } from "@/lib/crypto";
import { lifecycleMode } from "@/lib/lifecycle/config";
import { transportFor } from "@/lib/lifecycle/transport";
import { notificationPrefs, type NotificationKind } from "@/lib/notification-kinds";
import { currentDigestPeriod, type DigestFrequency } from "@/lib/digest/schedule";

// The three content emails. Each is one email_sends row per account per period, queued by the scheduler tick and sent by
// the lifecycle sender, exactly like the account digest. The row is created whether or not there is anything to say;
// when the email is built and there is nothing to report, the row is marked "skipped" instead of sent.

export type ContentEmailKind = "ready" | "ai-answers" | "impact";

export const CONTENT_EMAILS: Record<ContentEmailKind, { pref: NotificationKind; frequency: DigestFrequency; prefix: string }> = {
  // A morning alert: anything that passed QA and is still waiting to be published.
  ready: { pref: "readyAlert", frequency: "daily", prefix: "ready" },
  // What the AI assistants said about the brand this week, against last week.
  "ai-answers": { pref: "aiAnswers", frequency: "weekly", prefix: "ai-answers" },
  // How the published content is doing. Sent only once the account has published something.
  impact: { pref: "contentImpact", frequency: "weekly", prefix: "impact" },
};

export const CONTENT_EMAIL_KINDS = Object.keys(CONTENT_EMAILS) as ContentEmailKind[];

/** The step name on the send row, for example "ready-2026-11-08" or "ai-answers-2026-W45". */
export function contentStep(kind: ContentEmailKind, key: string) {
  return `${CONTENT_EMAILS[kind].prefix}-${key}`;
}

/**
 * Creates this period's content-email rows for every account that wants them and whose send time has come.
 * Does nothing when LIFECYCLE_EMAIL_MODE is off. Returns how many rows were created.
 */
export async function enqueueContentEmails(db: Db, now = new Date()): Promise<number> {
  if (!transportFor(lifecycleMode())) return 0;

  const users = await db
    .select({ id: schema.users.id, notifications: schema.users.notifications })
    .from(schema.users)
    .where(eq(schema.users.disabled, false));

  const due: { userId: string; kind: ContentEmailKind; step: string }[] = [];
  for (const u of users) {
    const prefs = notificationPrefs(u.notifications);
    for (const kind of CONTENT_EMAIL_KINDS) {
      if (!prefs[CONTENT_EMAILS[kind].pref]) continue;
      const period = currentDigestPeriod(now, CONTENT_EMAILS[kind].frequency);
      if (period) due.push({ userId: u.id, kind, step: contentStep(kind, period.key) });
    }
  }
  if (!due.length) return 0;

  const existing = new Set(
    (
      await db
        .select({ userId: schema.emailSends.userId, step: schema.emailSends.step })
        .from(schema.emailSends)
        .where(inArray(schema.emailSends.step, [...new Set(due.map((d) => d.step))]))
    ).map((r) => `${r.userId}|${r.step}`),
  );

  let created = 0;
  for (const { userId, kind, step } of due) {
    if (existing.has(`${userId}|${step}`)) continue;
    const rows = await db
      .insert(schema.emailSends)
      .values({ token: randomToken(), userId, step, kind, status: "pending", dueAt: now })
      .onConflictDoNothing()
      .returning({ id: schema.emailSends.id });
    created += rows.length;
  }
  return created;
}
