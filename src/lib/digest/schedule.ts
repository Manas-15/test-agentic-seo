import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db";
import { schema } from "@/db";
import { randomToken } from "@/lib/crypto";
import { lifecycleMode } from "@/lib/lifecycle/config";
import { transportFor } from "@/lib/lifecycle/transport";
import { notificationPrefs } from "@/lib/notification-kinds";

// The account digest is sent once per period to each account: once a week (Monday, 07:00 IST = 01:30 UTC) by default, or
// once a day (07:00 IST = 01:30 UTC) when the account chose "daily". Each period is one email_sends row with step "digest-<period>", so the
// unique (user, step) index means a period is never created, or sent, twice.

/** The digest goes out at 07:00 IST, which is 01:30 UTC, in minutes after UTC midnight. */
export const DIGEST_SEND_UTC_MINUTES = 1 * 60 + 30;

export type DigestFrequency = "weekly" | "daily";

export type DigestPeriod = { key: string; frequency: DigestFrequency };

/** ISO week of a date, for example "2026-W44". */
export function isoWeekKey(date: Date): string {
  const t = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = t.getUTCDay() || 7; // Monday = 1 ... Sunday = 7
  t.setUTCDate(t.getUTCDate() + 4 - day); // the Thursday of this ISO week decides the year
  const yearStart = Date.UTC(t.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((t.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/**
 * The period a digest is due in right now, or null when its send time has not come yet. Weekly: the current ISO week,
 * due from Monday 01:30 UTC (07:00 IST). Daily: today, due from 01:30 UTC.
 */
export function currentDigestPeriod(now: Date, frequency: DigestFrequency): DigestPeriod | null {
  if (frequency === "daily") {
    if (now.getUTCHours() * 60 + now.getUTCMinutes() < DIGEST_SEND_UTC_MINUTES) return null;
    return { key: now.toISOString().slice(0, 10), frequency };
  }
  // Monday of this ISO week (Sunday counts as the end of the week that started six days earlier).
  const daysSinceMonday = (now.getUTCDay() + 6) % 7;
  const mondaySendAt = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysSinceMonday, 1, 30);
  if (now.getTime() < mondaySendAt) return null;
  return { key: isoWeekKey(now), frequency };
}

/** The step name stored on the send row: "digest-2026-W44" or "digest-2026-10-30". */
export function digestStep(period: DigestPeriod) {
  return `digest-${period.key}`;
}

/** How often this account wants the digest, from its notification choices. */
export function digestFrequency(notifications: Parameters<typeof notificationPrefs>[0]): DigestFrequency {
  return notificationPrefs(notifications).digestDaily ? "daily" : "weekly";
}

/**
 * Creates this period's digest row for every account whose digest is on and whose send time has come. Runs from the
 * scheduler tick. Does nothing when LIFECYCLE_EMAIL_MODE is off, so no digest is queued that could never go out.
 * Returns how many rows were created.
 */
export async function enqueueDigests(db: Db, now = new Date()): Promise<number> {
  if (!transportFor(lifecycleMode())) return 0;

  const users = await db
    .select({ id: schema.users.id, notifications: schema.users.notifications })
    .from(schema.users)
    .where(eq(schema.users.disabled, false));

  // Each account's due period, then one query for the periods that already have a row (most ticks find none to add).
  const due = users.flatMap((u) => {
    if (!notificationPrefs(u.notifications).digest) return [];
    const period = currentDigestPeriod(now, digestFrequency(u.notifications));
    return period ? [{ userId: u.id, step: digestStep(period) }] : [];
  });
  if (!due.length) return 0;
  const existing = new Set(
    (
      await db
        .select({ userId: schema.emailSends.userId, step: schema.emailSends.step })
        .from(schema.emailSends)
        .where(and(eq(schema.emailSends.kind, "digest"), inArray(schema.emailSends.step, [...new Set(due.map((d) => d.step))])))
    ).map((r) => `${r.userId}|${r.step}`),
  );

  let created = 0;
  for (const { userId, step } of due) {
    if (existing.has(`${userId}|${step}`)) continue;
    const rows = await db
      .insert(schema.emailSends)
      .values({
        token: randomToken(),
        userId,
        step,
        kind: "digest",
        status: "pending",
        dueAt: now,
      })
      .onConflictDoNothing()
      .returning({ id: schema.emailSends.id });
    created += rows.length;
  }
  return created;
}
