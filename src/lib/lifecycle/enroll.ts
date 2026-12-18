import "server-only";
import { and, eq, notInArray } from "drizzle-orm";
import type { Db } from "@/db";
import { schema } from "@/db";
import { randomToken } from "@/lib/crypto";
import { DAY_MS } from "./config";
import { SEQUENCE } from "./sequence";

// Each account gets one row per step. The unique (user, step) index makes enrolling twice a no-op.

/**
 * Creates the sequence for a new account: the welcome email is due now, and each tip is due on its day after sign-up.
 * Runs even when sending is off, so the steps are there when sending is turned on. Never throws into the sign-up.
 */
export async function enrollNewUser(db: Db, userId: string, signedUpAt = new Date()) {
  const rows = SEQUENCE.map((e) => ({
    token: randomToken(),
    userId,
    step: e.key,
    kind: e.kind,
    status: "pending" as const,
    dueAt: new Date(signedUpAt.getTime() + e.day * DAY_MS),
  }));
  await db.insert(schema.emailSends).values(rows).onConflictDoNothing();
}

/**
 * Admin-run backfill: starts the tips for free accounts that have no sequence yet. Day 1 is due now, so the tips
 * arrive one a day for a week. No welcome email, since these accounts signed up before the feature existed.
 * Returns how many accounts were enrolled.
 */
export async function enrollExistingFreeUsers(db: Db, now = new Date()): Promise<number> {
  const enrolled = db.select({ id: schema.emailSends.userId }).from(schema.emailSends);
  const candidates = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(and(eq(schema.users.plan, "free"), eq(schema.users.disabled, false), notInArray(schema.users.id, enrolled)));
  if (!candidates.length) return 0;

  const tips = SEQUENCE.filter((e) => e.kind === "tips");
  const rows = candidates.flatMap((u) =>
    tips.map((e) => ({
      token: randomToken(),
      userId: u.id,
      step: e.key,
      kind: e.kind,
      status: "pending" as const,
      dueAt: new Date(now.getTime() + (e.day - 1) * DAY_MS),
    })),
  );
  // Insert in chunks so one statement never gets too large.
  for (let i = 0; i < rows.length; i += 500) {
    await db.insert(schema.emailSends).values(rows.slice(i, i + 500)).onConflictDoNothing();
  }
  return candidates.length;
}
