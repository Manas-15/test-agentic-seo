"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { UNLIMITED, type Plan } from "@/lib/plans";
import { addCredits } from "@/lib/billing/credits";
import { PLAN_CREDITS } from "@/lib/credits";

// Admin controls for one account's plan, site limit and web search. Every change is admin-only.

const PLANS: Plan[] = ["free", "starter", "pro", "internal"];

function refresh(userId: string) {
  revalidatePath("/admin/users");
  revalidatePath("/admin/payments");
  revalidatePath(`/admin/users/${userId}`);
}

export async function setPlanAction(userId: string, plan: string) {
  await requireAdmin();
  if (!PLANS.includes(plan as Plan)) return;
  const db = await getDb();
  // Only Free credits have the 7-day window. A paid or internal plan set by hand never expires.
  const [before] = await db.select({ credits: schema.users.credits }).from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  await db.update(schema.users).set({ plan: plan as Plan, ...(plan !== "free" ? { creditsExpireAt: null } : {}) }).where(eq(schema.users.id, userId));
  // Moving an account to a paid plan by hand gives it that plan's monthly credits, topped up to the allowance (never less than it has).
  if ((plan === "starter" || plan === "pro") && before && before.credits < PLAN_CREDITS[plan]) {
    await addCredits(db, userId, PLAN_CREDITS[plan] - before.credits, `${plan === "pro" ? "Pro" : "Starter"} plan set by an admin: monthly credits`, "admin");
  }
  refresh(userId);
}

/** Adds credits to an account by hand (goodwill, a refund, a test account). */
export async function addCreditsAction(userId: string, amount: number) {
  const admin = await requireAdmin();
  const n = Math.floor(amount);
  if (!Number.isFinite(n) || n === 0 || Math.abs(n) > 10000) return;
  await addCredits(await getDb(), userId, n, `Added by ${admin.email}`, "admin");
  refresh(userId);
}

/** null = the plan's limit, UNLIMITED = no site limit, or a number of sites. */
export async function setSiteLimitAction(userId: string, limit: number | null) {
  await requireAdmin();
  const value = limit == null ? null : limit === UNLIMITED ? UNLIMITED : Math.max(0, Math.floor(limit));
  const db = await getDb();
  await db.update(schema.users).set({ siteLimitOverride: value }).where(eq(schema.users.id, userId));
  refresh(userId);
}

/** Web search is on in every plan, so "on" clears the override and "off" forces it off for this account. */
export async function setWebSearchAction(userId: string, value: boolean | null) {
  await requireAdmin();
  const db = await getDb();
  await db.update(schema.users).set({ webSearchOverride: value === true ? null : value }).where(eq(schema.users.id, userId));
  refresh(userId);
}

/** The "Account active" switch. Turning an account off logs it out and stops its jobs. You cannot switch off your own account. */
export async function setAccountActiveAction(userId: string, active: boolean) {
  const admin = await requireAdmin();
  if (userId === admin.id) return;
  const db = await getDb();
  await db.update(schema.users).set({ disabled: !active }).where(eq(schema.users.id, userId));
  if (!active) await db.delete(schema.sessions).where(eq(schema.sessions.userId, userId));
  refresh(userId);
}

export type CreateAccountResult = { ok: boolean; message: string };

/** Adds an account by hand. It signs in with an email code like any other account, so no password is set. Admin accounts skip the waitlist. */
export async function createAccountAction(fd: FormData): Promise<CreateAccountResult> {
  await requireAdmin();
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const name = String(fd.get("name") ?? "").trim();
  const plan = String(fd.get("plan") ?? "free");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, message: "Enter a valid email address." };
  if (!PLANS.includes(plan as Plan)) return { ok: false, message: "Choose a plan." };
  const db = await getDb();
  const [taken] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email)).limit(1);
  if (taken) return { ok: false, message: `${email} already has an account.` };
  const [created] = await db
    .insert(schema.users)
    .values({ email, name: name || email.split("@")[0], passwordHash: "" })
    .returning({ id: schema.users.id });
  // A paid or internal plan goes through the same path as the plan picker, so its monthly credits are added.
  if (plan !== "free") await setPlanAction(created.id, plan);
  refresh(created.id);
  return { ok: true, message: `Created ${email}.` };
}

/** Deletes an account and everything it owns. You cannot delete your own account. */
export async function deleteAccountAction(userId: string): Promise<CreateAccountResult> {
  const admin = await requireAdmin();
  if (userId === admin.id) return { ok: false, message: "You cannot delete your own account." };
  const db = await getDb();
  const [row] = await db.select({ email: schema.users.email }).from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!row) return { ok: false, message: "That account no longer exists." };
  await db.delete(schema.users).where(eq(schema.users.id, userId));
  refresh(userId);
  return { ok: true, message: `Deleted ${row.email}.` };
}
