import "server-only";
import { and, desc, eq, gt, gte, inArray, isNull, or, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { schema } from "@/db";
import { PLAN_CREDITS, billingWeek, creditsExpired, freeCreditsExpiry, isPaidPlan, outOfCreditsMessage, weekRemaining, weeklyAllowance, type CreditKind, type ShortfallReason } from "@/lib/credits";
import { monthStart } from "@/lib/plans";

export class OutOfCreditsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OutOfCreditsError";
  }
}

async function ledger(db: Db, userId: string, delta: number, balanceAfter: number, kind: CreditKind, note: string, siteId?: string | null, reference?: string | null) {
  await db.insert(schema.creditTransactions).values({ userId, siteId: siteId ?? null, delta, balanceAfter, kind, note: note.slice(0, 200), reference: reference ?? null });
}

/** Credits the account can use now. Expired free credits count as 0. */
export async function creditBalance(db: Db, userId: string): Promise<number> {
  const [u] = await db.select({ credits: schema.users.credits, expires: schema.users.creditsExpireAt }).from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!u) return 0;
  return creditsExpired(u.expires) ? 0 : u.credits;
}

export async function creditsExpireAt(db: Db, userId: string): Promise<Date | null> {
  const [u] = await db.select({ expires: schema.users.creditsExpireAt }).from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  return u?.expires ?? null;
}

async function ownerOf(db: Db, siteId: string): Promise<{ id: string; plan: string } | null> {
  const [row] = await db
    .select({ id: schema.users.id, plan: schema.users.plan })
    .from(schema.sites)
    .innerJoin(schema.users, eq(schema.users.id, schema.sites.ownerId))
    .where(eq(schema.sites.id, siteId))
    .limit(1);
  return row ?? null;
}

/**
 * Takes credits from the account. Returns false, and takes nothing, when the balance is too low.
 * The balance check and the deduction are one statement, so two jobs cannot spend the same credits.
 * Internal accounts are never charged.
 */
export async function spendCredits(db: Db, userId: string, amount: number, note: string, siteId?: string | null): Promise<boolean> {
  if (amount <= 0) return true;
  const [u] = await db.select({ plan: schema.users.plan }).from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!u) return false;
  if (u.plan === "internal") return true;
  // Paid plans also have a weekly share of the month's credits.
  if (isPaidPlan(u.plan)) {
    const w = await weeklyStatus(db, userId);
    if (w.limited && w.remaining < amount) return false;
  }
  const [row] = await db
    .update(schema.users)
    .set({ credits: sql`${schema.users.credits} - ${amount}` })
    .where(and(eq(schema.users.id, userId), gte(schema.users.credits, amount), or(isNull(schema.users.creditsExpireAt), gt(schema.users.creditsExpireAt, new Date()))))
    .returning({ credits: schema.users.credits });
  if (!row) return false;
  await ledger(db, userId, -amount, row.credits, "spend", note, siteId);
  return true;
}

/** Same as spendCredits, for the account that owns a site. */
export async function spendSiteCredits(db: Db, siteId: string, amount: number, note: string): Promise<boolean> {
  const owner = await ownerOf(db, siteId);
  return owner ? spendCredits(db, owner.id, amount, note, siteId) : false;
}

/** Like spendSiteCredits, but throws a message for the person when the balance is too low. */
export async function requireSiteCredits(db: Db, siteId: string, amount: number, note: string): Promise<void> {
  if (await spendSiteCredits(db, siteId, amount, note)) return;
  throw new OutOfCreditsError(await explainShortfall(db, siteId, amount));
}

/** Why `amount` credits cannot be spent for a site's owner right now, in words for the person. */
export async function explainShortfall(db: Db, siteId: string, amount: number): Promise<string> {
  const owner = await ownerOf(db, siteId);
  if (!owner) return "This site has no account to pay for the work.";
  const expired = creditsExpired(await creditsExpireAt(db, owner.id));
  const have = await creditBalance(db, owner.id);
  const w = await weeklyStatus(db, owner.id);
  let reason: ShortfallReason = "balance";
  if (expired) reason = "expired";
  else if (w.limited && w.remaining < amount && have >= amount) reason = "week";
  return outOfCreditsMessage({ reason, plan: owner.plan, needed: amount, have, allowance: w.allowance, weekEnd: w.weekEnd });
}

/** Start of the paid month: the latest monthly reset (a Stripe invoice), or the calendar month for accounts set up by hand. */
async function periodStart(db: Db, userId: string): Promise<Date> {
  const [row] = await db
    .select({ at: schema.creditTransactions.createdAt })
    .from(schema.creditTransactions)
    .where(and(eq(schema.creditTransactions.userId, userId), eq(schema.creditTransactions.kind, "monthly"), sql`${schema.creditTransactions.reference} is not null`))
    .orderBy(desc(schema.creditTransactions.createdAt))
    .limit(1);
  return row?.at ?? monthStart();
}

/**
 * This week's credits for a paid account: a quarter of the monthly credits, plus top-ups bought this week, minus what was spent.
 * `limited` is false for Free and internal accounts, which have no weekly limit.
 */
export async function weeklyStatus(db: Db, userId: string, now = new Date()) {
  const [u] = await db.select({ plan: schema.users.plan }).from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  const allowance = u ? weeklyAllowance(u.plan) : null;
  if (!u || allowance === null) return { limited: false as const, allowance: null, spent: 0, topups: 0, remaining: Infinity, weekEnd: null as Date | null };
  const week = billingWeek(await periodStart(db, userId), now);
  const [r] = await db
    .select({
      spent: sql<number>`coalesce(sum(case when ${schema.creditTransactions.kind} in ('spend','refund') then -${schema.creditTransactions.delta} else 0 end), 0)`.mapWith(Number),
      topups: sql<number>`coalesce(sum(case when ${schema.creditTransactions.kind} in ('topup','admin') and ${schema.creditTransactions.delta} > 0 then ${schema.creditTransactions.delta} else 0 end), 0)`.mapWith(Number),
    })
    .from(schema.creditTransactions)
    .where(and(eq(schema.creditTransactions.userId, userId), gte(schema.creditTransactions.createdAt, week.start)));
  return { limited: true as const, allowance, spent: r?.spent ?? 0, topups: r?.topups ?? 0, remaining: weekRemaining(allowance, r?.topups ?? 0, r?.spent ?? 0), weekEnd: week.end };
}

/** Adds the credits of one paid top-up. `reference` (the Stripe session id) makes a repeated webhook do nothing. */
export async function grantTopup(db: Db, userId: string, credits: number, reference: string): Promise<boolean> {
  const [seen] = await db
    .select({ id: schema.creditTransactions.id })
    .from(schema.creditTransactions)
    .where(and(eq(schema.creditTransactions.userId, userId), eq(schema.creditTransactions.reference, reference)))
    .limit(1);
  if (seen) return false;
  await addCredits(db, userId, credits, `Top-up: ${credits} credits for this week`, "topup", reference);
  return true;
}

/** Gives credits back, for example when an article failed before any draft was saved. */
export async function refundSiteCredits(db: Db, siteId: string, amount: number, note: string): Promise<void> {
  const owner = await ownerOf(db, siteId);
  if (!owner || owner.plan === "internal" || amount <= 0) return;
  const [row] = await db
    .update(schema.users)
    .set({ credits: sql`${schema.users.credits} + ${amount}` })
    .where(eq(schema.users.id, owner.id))
    .returning({ credits: schema.users.credits });
  if (row) await ledger(db, owner.id, amount, row.credits, "refund", note, siteId);
}

/** True when the site's owner can pay `amount` now. Used by the scheduler to skip work it could not start. */
export async function siteCanAfford(db: Db, siteId: string, amount: number): Promise<boolean> {
  const owner = await ownerOf(db, siteId);
  if (!owner) return false;
  if (owner.plan === "internal") return true;
  if ((await creditBalance(db, owner.id)) < amount) return false;
  const w = await weeklyStatus(db, owner.id);
  return !w.limited || w.remaining >= amount;
}

/**
 * The monthly reset when a subscription is paid: the balance becomes the plan's allowance. Unused credits do not roll over.
 * `reference` (the Stripe invoice id) makes a repeated webhook do nothing. Returns false when it was already applied.
 */
export async function resetMonthlyCredits(db: Db, userId: string, plan: "starter" | "pro", reference: string): Promise<boolean> {
  const [seen] = await db
    .select({ id: schema.creditTransactions.id })
    .from(schema.creditTransactions)
    .where(and(eq(schema.creditTransactions.userId, userId), eq(schema.creditTransactions.reference, reference)))
    .limit(1);
  if (seen) return false;
  const allowance = PLAN_CREDITS[plan];
  const [before] = await db.select({ credits: schema.users.credits }).from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!before) return false;
  // A paid month replaces the free 7-day window: the credits last until the next renewal.
  await db.update(schema.users).set({ credits: allowance, creditsExpireAt: null }).where(eq(schema.users.id, userId));
  await ledger(db, userId, allowance - before.credits, allowance, "monthly", `${plan === "pro" ? "Pro" : "Starter"} monthly credits`, null, reference);
  return true;
}

/** Adds credits by hand (support, or a goodwill grant). */
export async function addCredits(db: Db, userId: string, amount: number, note: string, kind: CreditKind = "admin", reference: string | null = null): Promise<number> {
  // Credits added to a Free account that ran out of time start a new 7-day window.
  const [before] = await db.select({ plan: schema.users.plan, expires: schema.users.creditsExpireAt }).from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  const [row] = await db
    .update(schema.users)
    .set({
      credits: sql`${schema.users.credits} + ${amount}`,
      ...(before?.plan === "free" && amount > 0 && creditsExpired(before.expires) ? { creditsExpireAt: freeCreditsExpiry() } : {}),
    })
    .where(eq(schema.users.id, userId))
    .returning({ credits: schema.users.credits });
  if (!row) throw new Error("Account not found.");
  await ledger(db, userId, amount, row.credits, kind, note, null, reference);
  return row.credits;
}

export async function recentTransactions(db: Db, userId: string, limit = 25) {
  return db.select().from(schema.creditTransactions).where(eq(schema.creditTransactions.userId, userId)).orderBy(desc(schema.creditTransactions.createdAt)).limit(limit);
}

/** Credits used this month, by site, for the Plan and usage page. */
export async function spentThisMonthBySite(db: Db, userId: string, since: Date): Promise<Map<string, number>> {
  const rows = await db
    .select({ siteId: schema.creditTransactions.siteId, spent: sql<number>`coalesce(sum(-${schema.creditTransactions.delta}), 0)`.mapWith(Number) })
    .from(schema.creditTransactions)
    .where(and(eq(schema.creditTransactions.userId, userId), inArray(schema.creditTransactions.kind, ["spend", "refund"]), gte(schema.creditTransactions.createdAt, since)))
    .groupBy(schema.creditTransactions.siteId);
  return new Map(rows.filter((r) => r.siteId).map((r) => [r.siteId as string, r.spent]));
}
