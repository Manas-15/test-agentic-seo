import { isPaidPlan, type PaidPlan } from "@/lib/credits";

// Billing rules with no server code, so they can be tested on their own.
// Starter and Pro are each one flat monthly Stripe price. The account's credits are reset to the plan's allowance
// each time a subscription payment succeeds (see resetMonthlyCredits).

/** Subscription states that let a site run its AI work. Anything else locks a billed account. */
export const PAID_STATUSES = ["active", "trialing"] as const;

/**
 * True when the account is billed through Stripe and its subscription does not allow service right now.
 * Accounts with no Stripe customer (free, or set by an admin) are never locked by billing.
 */
export function billingLocked(u: { plan: string; stripeCustomerId: string | null; subscriptionStatus: string | null }): boolean {
  if (!isPaidPlan(u.plan)) return false;
  if (!u.stripeCustomerId) return false;
  return !(PAID_STATUSES as readonly string[]).includes(u.subscriptionStatus ?? "");
}

/** Which plan a Stripe price id belongs to, or null when it is not one of ours. */
export function planForPrice(priceId: string | null | undefined, ids: { starter?: string; pro?: string }): PaidPlan | null {
  if (!priceId) return null;
  if (ids.starter && priceId === ids.starter) return "starter";
  if (ids.pro && priceId === ids.pro) return "pro";
  return null;
}

/** Invoice reasons that start a new month of credits. Proration and manual invoices do not. */
export function startsNewMonth(billingReason: string | null | undefined): boolean {
  return billingReason === "subscription_create" || billingReason === "subscription_cycle";
}
