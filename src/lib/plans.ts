import "server-only";
import { count, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { schema } from "@/db";
import { PLAN_PRICE } from "@/lib/credits";

// Plan rules that the app enforces. Admins can override a single account's site limit and web search.
// Site limit: null means unlimited. Web search: the ChatGPT and Gemini checks use live web search, which is our biggest AI cost.

export type Plan = "free" | "starter" | "pro" | "internal";

export const PLAN_LABEL: Record<Plan, string> = {
  free: "Free",
  starter: "Starter",
  pro: "Pro",
  internal: "Internal (no charge)",
};

/** Admin override value for an unlimited site count. */
export const UNLIMITED = -1;

export type Entitlements = { plan: Plan; siteLimit: number | null; webSearch: boolean; siteLimitOverridden: boolean; webSearchOverridden: boolean };

export function entitlements(u: { plan: Plan; siteLimitOverride: number | null; webSearchOverride: boolean | null }): Entitlements {
  // No plan caps sites: credits are the limit. An admin can still set a cap on one account.
  const planSites = null;
  // Every plan runs the ChatGPT and Gemini checks. Free is held back by its prompt, run and article limits instead.
  const planWeb = true;
  const siteLimit = u.siteLimitOverride == null ? planSites : u.siteLimitOverride === UNLIMITED ? null : u.siteLimitOverride;
  return {
    plan: u.plan,
    siteLimit,
    webSearch: u.webSearchOverride ?? planWeb,
    siteLimitOverridden: u.siteLimitOverride != null,
    webSearchOverridden: u.webSearchOverride != null,
  };
}

async function userEntitlements(db: Db, userId: string) {
  const [u] = await db
    .select({ plan: schema.users.plan, siteLimitOverride: schema.users.siteLimitOverride, webSearchOverride: schema.users.webSearchOverride })
    .from(schema.users)
    .where(eq(schema.users.id, userId))
    .limit(1);
  return u ? entitlements(u) : null;
}

/** Throws a message for the person when the account has no site left on its plan. */
export async function assertSiteSlot(db: Db, userId: string) {
  const ent = await userEntitlements(db, userId);
  if (!ent || ent.siteLimit == null) return;
  const [row] = await db.select({ n: count() }).from(schema.sites).where(eq(schema.sites.ownerId, userId));
  const used = Number(row?.n ?? 0);
  if (used >= ent.siteLimit) {
    throw new Error(`Your plan allows ${ent.siteLimit} site${ent.siteLimit === 1 ? "" : "s"}. Ask support to raise it.`);
  }
}

/** True when the account may run ChatGPT and Gemini checks with live web search. */
export async function webSearchAllowed(db: Db, userId: string): Promise<boolean> {
  const ent = await userEntitlements(db, userId);
  return ent?.webSearch ?? false;
}

/**
 * Per-site guard rails. Credits are the real limit on how much work an account can do, so these only keep one site
 * from asking for an unreasonable amount. prompts: prompts a site can track. runsPerPrompt: runs per prompt and assistant.
 */
export type PlanLimits = { prompts: number; runsPerPrompt: number };

export const PLAN_LIMITS: Record<Plan, PlanLimits> = {
  free: { prompts: 10, runsPerPrompt: 3 },
  starter: { prompts: 20, runsPerPrompt: 5 },
  pro: { prompts: 30, runsPerPrompt: 5 },
  internal: { prompts: 50, runsPerPrompt: 10 },
};

/** The plan and its limits for the account that owns a site. */
export async function siteLimits(db: Db, siteId: string): Promise<{ plan: Plan; limits: PlanLimits }> {
  const [row] = await db
    .select({ plan: schema.users.plan })
    .from(schema.sites)
    .innerJoin(schema.users, eq(schema.users.id, schema.sites.ownerId))
    .where(eq(schema.sites.id, siteId))
    .limit(1);
  const plan: Plan = row?.plan ?? "free";
  return { plan, limits: PLAN_LIMITS[plan] };
}

/** AI assistants a plan checks prompts in. Free accounts get ChatGPT only; Gemini is a paid-plan feature. */
export type PromptEngine = "chatgpt" | "gemini";
export const PLAN_ENGINES: Record<Plan, PromptEngine[]> = {
  free: ["chatgpt"],
  starter: ["chatgpt", "gemini"],
  pro: ["chatgpt", "gemini"],
  internal: ["chatgpt", "gemini"],
};

/** First moment of the current month (UTC). The usage page counts from it. */
export function monthStart(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** Monthly charge for an account, in dollars. Free and internal accounts pay nothing. */
export function monthlyCharge(plan: Plan): number {
  return plan === "starter" || plan === "pro" ? PLAN_PRICE[plan] : 0;
}
