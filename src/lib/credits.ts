// Credit rules with no server code, so they can be tested on their own.
// Every AI action spends credits from the account's balance. Free gets a one-time 50, to use within 7 days. Starter and Pro get a fresh
// allowance each month when the subscription renews (unused credits do not roll over).

export type PaidPlan = "starter" | "pro";

export const PLAN_PRICE: Record<PaidPlan, number> = { starter: 49, pro: 69 };

/** Credits a plan starts with: Free once at sign-up, paid plans every month. */
export const PLAN_CREDITS = { free: 50, starter: 150, pro: 300 } as const;

/** Free credits must be used within this many days of sign-up. Paid plans' monthly credits last the billing month. */
export const FREE_CREDITS_DAYS = 7;

/** When free credits end, for an account created at `from`. */
export function freeCreditsExpiry(from: Date = new Date()): Date {
  return new Date(from.getTime() + FREE_CREDITS_DAYS * 86_400_000);
}

/** True when the credits have run out of time. A null expiry (paid and internal accounts) never expires. */
export function creditsExpired(expiresAt: Date | null | undefined, now: Date = new Date()): boolean {
  return Boolean(expiresAt && expiresAt.getTime() <= now.getTime());
}

/** Whole days left before the credits expire, counting part of a day as one. 0 when expired or never expiring. */
export function creditDaysLeft(expiresAt: Date | null | undefined, now: Date = new Date()): number {
  if (!expiresAt || creditsExpired(expiresAt, now)) return 0;
  return Math.ceil((expiresAt.getTime() - now.getTime()) / 86_400_000);
}

/** What each action costs. A prompt check covers one prompt in every AI assistant, all runs included. */
export const CREDIT_COST = {
  /** Asking ChatGPT and Gemini one prompt. */
  promptCheck: 1,
  /** Writing one new article: brief, draft, QA and rewrites. Revising an existing draft is free. */
  article: 10,
  /** An AI review of one existing article on the site: score, strengths and fixes. */
  articleReview: 1,
} as const;

export type CreditKind = "signup" | "monthly" | "spend" | "refund" | "topup" | "admin";

export const KIND_LABEL: Record<CreditKind, string> = {
  signup: "Welcome credits",
  monthly: "Monthly credits",
  spend: "Used",
  refund: "Refunded",
  topup: "Top-up",
  admin: "Added by support",
};

/** What the credits buy on the plan, in the words shown on the pricing page. */
export function creditsBuy(credits: number) {
  return { prompts: Math.floor(credits / CREDIT_COST.promptCheck), articles: Math.floor(credits / CREDIT_COST.article) };
}

export function isPaidPlan(plan: string): plan is PaidPlan {
  return plan === "starter" || plan === "pro";
}

// ---- Upgrades, weekly credits and top-ups ----

const RANK: Record<string, number> = { free: 0, starter: 1, pro: 2 };

/** Paid plans an account can move up to. Only higher plans: Free can choose Starter or Pro, Starter only Pro, Pro none. */
export function upgradeTargets(plan: string): PaidPlan[] {
  const here = RANK[plan] ?? 0;
  return (["starter", "pro"] as const).filter((p) => RANK[p] > here);
}

/** True when `target` is a higher plan than `current`. */
export function isUpgrade(current: string, target: string): boolean {
  return (RANK[target] ?? -1) > (RANK[current] ?? 0);
}

/** A paid month is split into 4 weeks of credits. */
export const WEEKS_PER_MONTH = 4;
const WEEK_MS = 7 * 86_400_000;

/** Credits a paid plan can use in one week: a quarter of its monthly credits, rounded up. Null for Free and internal (no weekly limit). */
export function weeklyAllowance(plan: string): number | null {
  return isPaidPlan(plan) ? Math.ceil(PLAN_CREDITS[plan] / WEEKS_PER_MONTH) : null;
}

/** A top-up: extra credits for the current week, bought once with a card. */
export const TOPUP = { credits: 25, priceUsd: 10 } as const;

/** Which of the 4 weeks of the paid month `now` is in, and when that week starts and ends. The 4th week runs to the renewal. */
export function billingWeek(periodStart: Date, now: Date = new Date()) {
  const index = Math.max(0, Math.min(WEEKS_PER_MONTH - 1, Math.floor((now.getTime() - periodStart.getTime()) / WEEK_MS)));
  const start = new Date(periodStart.getTime() + index * WEEK_MS);
  const end = index === WEEKS_PER_MONTH - 1 ? null : new Date(start.getTime() + WEEK_MS);
  return { index, start, end };
}

/** Credits left this week: the weekly allowance plus this week's top-ups, minus what this week spent. */
export function weekRemaining(allowance: number, topups: number, spent: number): number {
  return Math.max(0, allowance + topups - spent);
}

export type ShortfallReason = "expired" | "week" | "balance";

/** What to tell a person who ran out of credits, with a way forward that only ever points up (never to a lower plan). */
export function outOfCreditsMessage(r: { reason: ShortfallReason; plan: string; needed: number; have: number; allowance?: number | null; weekEnd?: Date | null }): string {
  const ups = upgradeTargets(r.plan).map((p) => (p === "pro" ? "Pro" : "Starter"));
  const upgrade = ups.length ? ` or upgrade to ${ups.join(" or ")}` : "";
  const open = "Open Plan and usage";
  if (r.reason === "expired") return `Your free credits have expired (they last ${FREE_CREDITS_DAYS} days from sign-up). ${open} to upgrade to ${ups.join(" or ") || "a plan"}.`;
  if (r.reason === "week") {
    const renew = r.weekEnd ? ` Your weekly credits renew on ${r.weekEnd.toISOString().slice(0, 10)}.` : " Your credits renew with your next payment.";
    return `You have used this week's ${r.allowance} credits.${renew} ${open} to add a top-up for this week${upgrade}.`;
  }
  const need = `This needs ${r.needed} credit${r.needed === 1 ? "" : "s"} and your account has ${r.have}.`;
  return isPaidPlan(r.plan) ? `${need} ${open} to add a top-up${upgrade}.` : `${need} ${open} to upgrade to ${ups.join(" or ") || "a plan"}.`;
}
