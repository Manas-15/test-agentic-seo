import "server-only";
import Stripe from "stripe";
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { schema } from "@/db";
import { absoluteUrl } from "@/lib/lifecycle/config";
import { PLAN_CREDITS, TOPUP, isPaidPlan, isUpgrade, type PaidPlan } from "@/lib/credits";
import { addCredits, grantTopup, resetMonthlyCredits } from "./credits";
import { PAID_STATUSES, billingLocked, planForPrice, startsNewMonth } from "./rules";

// Stripe for the Starter and Pro plans. Keys and prices come from environment variables; nothing is stored in the code.
//   STRIPE_SECRET_KEY         the secret key from the Stripe dashboard
//   STRIPE_WEBHOOK_SECRET     the signing secret of the webhook endpoint (/api/stripe/webhook)
//   STRIPE_STARTER_PRICE_ID   the recurring monthly $49 price
//   STRIPE_PRO_PRICE_ID       the recurring monthly $69 price

function priceIds() {
  return { starter: process.env.STRIPE_STARTER_PRICE_ID, pro: process.env.STRIPE_PRO_PRICE_ID };
}

export function billingConfigured(): boolean {
  const ids = priceIds();
  return Boolean(process.env.STRIPE_SECRET_KEY && ids.starter && ids.pro);
}

export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Billing is not set up yet. Ask the admin to add the Stripe keys.");
  return new Stripe(key);
}

async function userRow(db: Db, userId: string) {
  const [u] = await db
    .select({
      id: schema.users.id,
      email: schema.users.email,
      plan: schema.users.plan,
      stripeCustomerId: schema.users.stripeCustomerId,
      stripeSubscriptionId: schema.users.stripeSubscriptionId,
      subscriptionStatus: schema.users.subscriptionStatus,
    })
    .from(schema.users)
    .where(eq(schema.users.id, userId))
    .limit(1);
  return u;
}

/** True when the site's owner is billed through Stripe and not paid up, so its AI work must stop. */
export async function siteLocked(db: Db, siteId: string): Promise<boolean> {
  const [row] = await db
    .select({ plan: schema.users.plan, stripeCustomerId: schema.users.stripeCustomerId, subscriptionStatus: schema.users.subscriptionStatus })
    .from(schema.sites)
    .innerJoin(schema.users, eq(schema.users.id, schema.sites.ownerId))
    .where(eq(schema.sites.id, siteId))
    .limit(1);
  return row ? billingLocked(row) : false;
}

/**
 * Starts a Checkout for Starter or Pro. Tax is calculated by Stripe Tax; the card is taken here.
 * An account that already has a live subscription changes plan in place instead (see changePlan).
 */
export async function startCheckout(db: Db, userId: string, plan: PaidPlan, returnPath?: string): Promise<string> {
  const stripe = getStripe();
  const price = priceIds()[plan];
  if (!price) throw new Error("Billing is not set up yet. Ask the admin to add the plan prices.");
  const u = await userRow(db, userId);
  if (!u) throw new Error("Account not found.");
  if (u.plan === "internal") throw new Error("This account has no charge, so it has nothing to buy.");

  if (u.stripeSubscriptionId && (PAID_STATUSES as readonly string[]).includes(u.subscriptionStatus ?? "")) {
    await changePlan(db, u, plan);
    return absoluteUrl("/account/plan?billing=changed");
  }

  let customerId = u.stripeCustomerId;
  if (!customerId) {
    const customer = await stripe.customers.create({ email: u.email, metadata: { userId: u.id } });
    customerId = customer.id;
    await db.update(schema.users).set({ stripeCustomerId: customerId }).where(eq(schema.users.id, u.id));
  }

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    client_reference_id: u.id,
    metadata: { plan },
    subscription_data: { metadata: { plan } },
    line_items: [{ price, quantity: 1 }],
    automatic_tax: { enabled: true },
    billing_address_collection: "required",
    customer_update: { address: "auto", name: "auto" },
    success_url: absoluteUrl(returnPath ?? "/account/plan?billing=started"),
    cancel_url: absoluteUrl(returnPath ?? "/account/plan"),
  });
  if (!session.url) throw new Error("Stripe did not return a checkout page. Try again.");
  return session.url;
}

/**
 * Moves a live subscription up from Starter to Pro. The extra credits are added at once and Stripe prorates the price difference.
 * Moving down is not offered in the app.
 */
async function changePlan(db: Db, u: NonNullable<Awaited<ReturnType<typeof userRow>>>, plan: PaidPlan) {
  if (u.plan === plan) throw new Error(`You are already on the ${plan === "pro" ? "Pro" : "Starter"} plan.`);
  if (!isUpgrade(u.plan, plan)) throw new Error("You can only move up to a higher plan here. To lower your plan, use Manage billing.");
  const stripe = getStripe();
  const sub = await stripe.subscriptions.retrieve(u.stripeSubscriptionId!);
  const item = sub.items.data[0];
  const price = priceIds()[plan];
  if (!item || !price) throw new Error("Could not find your subscription in Stripe. Use Manage billing.");
  await stripe.subscriptions.update(sub.id, { items: [{ id: item.id, price }], metadata: { plan }, proration_behavior: "create_prorations" });
  await db.update(schema.users).set({ plan, creditsExpireAt: null }).where(eq(schema.users.id, u.id));
  const extra = PLAN_CREDITS[plan] - (isPaidPlan(u.plan) ? PLAN_CREDITS[u.plan] : 0);
  if (extra > 0) await addCredits(db, u.id, extra, `Upgrade to ${plan === "pro" ? "Pro" : "Starter"}`, "monthly");
}

/**
 * Starts a one-time Checkout for a top-up: extra credits for the current week of a paid plan.
 * Only accounts with a live subscription can buy one; Free accounts upgrade instead.
 */
export async function startTopupCheckout(db: Db, userId: string): Promise<string> {
  const stripe = getStripe();
  const u = await userRow(db, userId);
  if (!u) throw new Error("Account not found.");
  if (!isPaidPlan(u.plan) || !u.stripeCustomerId || !(PAID_STATUSES as readonly string[]).includes(u.subscriptionStatus ?? "")) {
    throw new Error("Top-ups are for Starter and Pro accounts with an active subscription.");
  }
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer: u.stripeCustomerId,
    client_reference_id: u.id,
    metadata: { topup: String(TOPUP.credits) },
    line_items: [
      {
        quantity: 1,
        price_data: { currency: "usd", unit_amount: TOPUP.priceUsd * 100, tax_behavior: "exclusive", product_data: { name: `${TOPUP.credits} extra credits (top-up)` } },
      },
    ],
    automatic_tax: { enabled: true },
    customer_update: { address: "auto", name: "auto" },
    success_url: absoluteUrl("/account/plan?billing=topup"),
    cancel_url: absoluteUrl("/account/plan"),
  });
  if (!session.url) throw new Error("Stripe did not return a checkout page. Try again.");
  return session.url;
}

/** Opens the Stripe billing portal, where the customer updates the card, downloads invoices or cancels. */
export async function billingPortalUrl(db: Db, userId: string): Promise<string> {
  const u = await userRow(db, userId);
  if (!u?.stripeCustomerId) throw new Error("There is no billing account yet. Subscribe to a plan first.");
  const portal = await getStripe().billingPortal.sessions.create({ customer: u.stripeCustomerId, return_url: absoluteUrl("/account/plan") });
  return portal.url;
}

function customerOf(c: string | Stripe.Customer | Stripe.DeletedCustomer | null | undefined): string | null {
  return typeof c === "string" ? c : c?.id ?? null;
}

/** Applies one Stripe event to the account it belongs to. Other event types are ignored. */
export async function applyStripeEvent(db: Db, event: Stripe.Event): Promise<"applied" | "ignored"> {
  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    // A paid top-up: the credits are for the current week. The session id stops a repeated event from adding them twice.
    if (session.mode === "payment" && session.metadata?.topup && session.client_reference_id) {
      const credits = Number(session.metadata.topup);
      if (session.payment_status !== "paid" || !Number.isInteger(credits) || credits <= 0 || credits > 1000) return "ignored";
      return (await grantTopup(db, session.client_reference_id, credits, session.id)) ? "applied" : "ignored";
    }
    if (session.mode !== "subscription" || !session.client_reference_id) return "ignored";
    const subscriptionId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id ?? null;
    const plan = session.metadata?.plan;
    await db
      .update(schema.users)
      .set({
        stripeCustomerId: customerOf(session.customer),
        stripeSubscriptionId: subscriptionId,
        subscriptionStatus: "active",
        ...(plan && isPaidPlan(plan) ? { plan, creditsExpireAt: null } : {}),
      })
      .where(and(eq(schema.users.id, session.client_reference_id)));
    return "applied";
  }

  if (event.type === "customer.subscription.created" || event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted") {
    const sub = event.data.object as Stripe.Subscription;
    const customerId = customerOf(sub.customer);
    if (!customerId) return "ignored";
    const status = event.type === "customer.subscription.deleted" ? "canceled" : sub.status;
    // A plan change made in the Stripe billing portal shows up here as a new price.
    const plan = planForPrice(sub.items?.data?.[0]?.price?.id, priceIds());
    await db
      .update(schema.users)
      .set({ stripeSubscriptionId: sub.id, subscriptionStatus: status, ...(plan && event.type !== "customer.subscription.deleted" ? { plan } : {}) })
      .where(eq(schema.users.stripeCustomerId, customerId));
    return "applied";
  }

  // A subscription payment succeeded: the account gets the plan's credits for the new month.
  if (event.type === "invoice.paid") {
    const invoice = event.data.object as Stripe.Invoice;
    const customerId = customerOf(invoice.customer);
    if (!customerId || !startsNewMonth(invoice.billing_reason)) return "ignored";
    const [u] = await db.select({ id: schema.users.id, plan: schema.users.plan }).from(schema.users).where(eq(schema.users.stripeCustomerId, customerId)).limit(1);
    if (!u || u.plan === "internal") return "ignored";
    // The invoice can arrive before the checkout event, so the plan is read from the invoice's own price first.
    const linePrice = invoice.lines?.data?.[0]?.pricing?.price_details?.price;
    const fromInvoice = planForPrice(typeof linePrice === "string" ? linePrice : linePrice?.id, priceIds());
    const plan = fromInvoice ?? (isPaidPlan(u.plan) ? u.plan : null);
    if (!plan) return "ignored";
    if (plan !== u.plan) await db.update(schema.users).set({ plan }).where(eq(schema.users.id, u.id));
    return (await resetMonthlyCredits(db, u.id, plan, invoice.id ?? `${customerId}:${invoice.created}`)) ? "applied" : "ignored";
  }

  return "ignored";
}
