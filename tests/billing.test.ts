import { and, eq, inArray } from "drizzle-orm";

// Stripe billing and credits: the plan prices, the lock rules, the credit ledger and the webhook events on an in-memory database.
process.env.PGLITE_DIR = "memory://";
process.env.APP_SECRET = "test-secret-billing";
process.env.APP_URL = "http://localhost:3000";
process.env.STRIPE_SECRET_KEY = "sk_test_dummy_for_tests";
process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_secret";
process.env.STRIPE_STARTER_PRICE_ID = "price_starter";
process.env.STRIPE_PRO_PRICE_ID = "price_pro";

import { CREDIT_COST, FREE_CREDITS_DAYS, PLAN_CREDITS, PLAN_PRICE, TOPUP, billingWeek, creditDaysLeft, creditsBuy, creditsExpired, freeCreditsExpiry, isUpgrade, outOfCreditsMessage, upgradeTargets, weekRemaining, weeklyAllowance } from "@/lib/credits";
import { billingLocked, planForPrice, startsNewMonth } from "@/lib/billing/rules";

describe("plans and credits", () => {
  it("prices Starter at $49 and Pro at $69, with Free at 50 credits", () => {
    expect(PLAN_PRICE).toEqual({ starter: 49, pro: 69 });
    expect(PLAN_CREDITS.free).toBe(50);
    expect(PLAN_CREDITS.pro).toBeGreaterThan(PLAN_CREDITS.starter);
  });

  it("says what credits buy in prompt checks and articles", () => {
    expect(creditsBuy(50)).toEqual({ prompts: 50, articles: 5 });
    expect(creditsBuy(150)).toEqual({ prompts: 150, articles: 15 });
    expect(CREDIT_COST.article).toBe(10);
  });

  it("maps Stripe prices to plans, and only counts renewals as a new month", () => {
    const ids = { starter: "price_starter", pro: "price_pro" };
    expect(planForPrice("price_starter", ids)).toBe("starter");
    expect(planForPrice("price_pro", ids)).toBe("pro");
    expect(planForPrice("price_other", ids)).toBeNull();
    expect(planForPrice(undefined, ids)).toBeNull();
    expect(startsNewMonth("subscription_create")).toBe(true);
    expect(startsNewMonth("subscription_cycle")).toBe(true);
    expect(startsNewMonth("subscription_update")).toBe(false);
    expect(startsNewMonth("manual")).toBe(false);
  });
});

describe("upgrades, weekly credits and top-ups", () => {
  it("only offers higher plans", () => {
    expect(upgradeTargets("free")).toEqual(["starter", "pro"]);
    expect(upgradeTargets("starter")).toEqual(["pro"]);
    expect(upgradeTargets("pro")).toEqual([]);
    expect(isUpgrade("starter", "pro")).toBe(true);
    expect(isUpgrade("pro", "starter")).toBe(false);
    expect(isUpgrade("starter", "starter")).toBe(false);
  });
  it("splits a paid month into 4 weeks of credits, none for Free", () => {
    expect(weeklyAllowance("starter")).toBe(38);
    expect(weeklyAllowance("pro")).toBe(75);
    expect(weeklyAllowance("free")).toBeNull();
    expect(weekRemaining(38, 25, 60)).toBe(3);
    expect(weekRemaining(38, 0, 99)).toBe(0);
  });
  it("finds the week of the paid month; the 4th week runs to the renewal", () => {
    const start = new Date("2026-11-01T00:00:00Z");
    expect(billingWeek(start, new Date("2026-11-03T00:00:00Z")).index).toBe(0);
    expect(billingWeek(start, new Date("2026-11-09T00:00:00Z")).index).toBe(1);
    const last = billingWeek(start, new Date("2026-11-30T00:00:00Z"));
    expect(last.index).toBe(3);
    expect(last.end).toBeNull();
  });
  it("points out of credits messages up, never down", () => {
    expect(outOfCreditsMessage({ reason: "balance", plan: "free", needed: 10, have: 3 })).toMatch(/upgrade to Starter or Pro/);
    const starter = outOfCreditsMessage({ reason: "week", plan: "starter", needed: 10, have: 90, allowance: 38 });
    expect(starter).toMatch(/top-up/);
    expect(starter).toMatch(/upgrade to Pro/);
    expect(starter).not.toMatch(/Starter or/);
    expect(outOfCreditsMessage({ reason: "week", plan: "pro", needed: 10, have: 90, allowance: 75 })).not.toMatch(/upgrade/);
  });
});

describe("free credit window", () => {
  const signup = new Date("2026-11-01T10:00:00Z");

  it("lasts 7 days from sign-up", () => {
    expect(FREE_CREDITS_DAYS).toBe(7);
    expect(freeCreditsExpiry(signup).toISOString()).toBe("2026-11-08T10:00:00.000Z");
  });

  it("counts days left, and expires at the end of the window", () => {
    const end = freeCreditsExpiry(signup);
    expect(creditDaysLeft(end, signup)).toBe(7);
    expect(creditDaysLeft(end, new Date("2026-11-07T11:00:00Z"))).toBe(1);
    expect(creditsExpired(end, new Date("2026-11-08T09:59:59Z"))).toBe(false);
    expect(creditsExpired(end, new Date("2026-11-08T10:00:00Z"))).toBe(true);
    expect(creditDaysLeft(end, new Date("2026-11-09T00:00:00Z"))).toBe(0);
  });

  it("never expires without an expiry date (paid and internal accounts)", () => {
    expect(creditsExpired(null)).toBe(false);
    expect(creditsExpired(undefined)).toBe(false);
  });
});

describe("billing lock", () => {
  const base = { plan: "pro", stripeCustomerId: "cus_1", subscriptionStatus: "active" };

  it("locks a Stripe-billed account that is not paid up", () => {
    expect(billingLocked({ ...base, subscriptionStatus: "past_due" })).toBe(true);
    expect(billingLocked({ ...base, subscriptionStatus: "canceled" })).toBe(true);
    expect(billingLocked({ ...base, plan: "starter", subscriptionStatus: null })).toBe(true);
  });

  it("does not lock a paid account, or accounts that are not billed through Stripe", () => {
    expect(billingLocked(base)).toBe(false);
    expect(billingLocked({ ...base, subscriptionStatus: "trialing" })).toBe(false);
    expect(billingLocked({ plan: "free", stripeCustomerId: null, subscriptionStatus: null })).toBe(false);
    expect(billingLocked({ plan: "pro", stripeCustomerId: null, subscriptionStatus: null })).toBe(false);
    expect(billingLocked({ plan: "internal", stripeCustomerId: "cus_1", subscriptionStatus: "canceled" })).toBe(false);
  });
});

describe("credits and Stripe events", () => {
  let m: Record<string, any> = {};
  let userId: string;
  let siteId: string;

  beforeAll(async () => {
    const { getDb, schema } = await import("@/db");
    const { withDefaults } = await import("@/lib/site-config");
    const stripe = await import("@/lib/billing/stripe");
    const credits = await import("@/lib/billing/credits");
    m = {
      db: await getDb(),
      schema,
      withDefaults,
      applyStripeEvent: stripe.applyStripeEvent,
      siteLocked: stripe.siteLocked,
      getStripe: stripe.getStripe,
      enqueue: (await import("@/lib/jobs/queue")).enqueue,
      ...credits,
    };
    const [u] = await m.db
      .insert(schema.users)
      .values({ email: "billing@example.com", name: "billing", passwordHash: "x", notifications: {} })
      .returning({ id: schema.users.id });
    userId = u.id;
    const [s] = await m.db
      .insert(schema.sites)
      .values({ ownerId: userId, name: "Billed Co", siteUrl: "https://billed.test", cmsType: "manual", config: withDefaults({}) })
      .returning({ id: schema.sites.id });
    siteId = s.id;
  });

  const userRow = async () => (await m.db.select().from(m.schema.users).where(eq(m.schema.users.id, userId)))[0];
  const ledger = async () => m.db.select().from(m.schema.creditTransactions).where(eq(m.schema.creditTransactions.userId, userId));

  it("a new account starts on Free with 50 credits", async () => {
    const u = await userRow();
    expect(u.plan).toBe("free");
    expect(u.credits).toBe(50);
  });

  it("spends credits and records each spend in the history", async () => {
    expect(await m.spendSiteCredits(m.db, siteId, CREDIT_COST.article, "New article: test")).toBe(true);
    expect((await userRow()).credits).toBe(40);
    const rows = await ledger();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ delta: -10, balanceAfter: 40, kind: "spend", siteId });
  });

  it("refuses a spend the balance cannot cover, and takes nothing", async () => {
    expect(await m.spendSiteCredits(m.db, siteId, 500, "too big")).toBe(false);
    expect((await userRow()).credits).toBe(40);
    await expect(m.requireSiteCredits(m.db, siteId, 500, "too big")).rejects.toThrow(/needs 500 credits and your account has 40/);
    expect(await m.siteCanAfford(m.db, siteId, 40)).toBe(true);
    expect(await m.siteCanAfford(m.db, siteId, 41)).toBe(false);
  });

  it("two spends at once cannot use the same credits", async () => {
    const results = await Promise.all(Array.from({ length: 6 }, () => m.spendSiteCredits(m.db, siteId, 10, "parallel")));
    expect(results.filter(Boolean)).toHaveLength(4);
    expect((await userRow()).credits).toBe(0);
  });

  it("gives credits back on a refund", async () => {
    await m.refundSiteCredits(m.db, siteId, CREDIT_COST.article, "Article failed");
    expect((await userRow()).credits).toBe(10);
  });

  it("free credits stop working after 7 days, and a paid month clears the window", async () => {
    const [f] = await m.db.insert(m.schema.users).values({ email: "expiring@example.com", passwordHash: "x" }).returning({ id: m.schema.users.id });
    const [fs] = await m.db.insert(m.schema.sites).values({ ownerId: f.id, name: "Expiring", siteUrl: "https://expiring.test", cmsType: "manual", config: m.withDefaults({}) }).returning({ id: m.schema.sites.id });
    const row = async () => (await m.db.select().from(m.schema.users).where(eq(m.schema.users.id, f.id)))[0];
    // A new account has a window of about 7 days.
    const days = creditDaysLeft((await row()).creditsExpireAt);
    expect(days).toBe(7);
    expect(await m.spendSiteCredits(m.db, fs.id, 1, "inside the window")).toBe(true);
    // Time runs out.
    await m.db.update(m.schema.users).set({ creditsExpireAt: new Date(Date.now() - 1000) }).where(eq(m.schema.users.id, f.id));
    expect(await m.creditBalance(m.db, f.id)).toBe(0);
    expect(await m.siteCanAfford(m.db, fs.id, 1)).toBe(false);
    expect(await m.spendSiteCredits(m.db, fs.id, 1, "after the window")).toBe(false);
    await expect(m.requireSiteCredits(m.db, fs.id, 1, "after the window")).rejects.toThrow(/free credits have expired/);
    // Support adds credits to an expired Free account: a new 7-day window starts.
    await m.addCredits(m.db, f.id, 20, "goodwill");
    expect(creditDaysLeft((await row()).creditsExpireAt)).toBe(7);
    expect(await m.spendSiteCredits(m.db, fs.id, 1, "after the grant")).toBe(true);
    // A paid month replaces the window.
    await m.db.update(m.schema.users).set({ stripeCustomerId: "cus_exp" }).where(eq(m.schema.users.id, f.id));
    const invoice = { id: "in_exp", customer: "cus_exp", billing_reason: "subscription_create", created: 3, lines: { data: [{ pricing: { price_details: { price: "price_starter" } } }] } };
    await m.applyStripeEvent(m.db, { type: "invoice.paid", data: { object: invoice } });
    const paid = await row();
    expect(paid.plan).toBe("starter");
    expect(paid.creditsExpireAt).toBeNull();
    expect(paid.credits).toBe(PLAN_CREDITS.starter);
  });

  it("never charges an internal account", async () => {
    const [i] = await m.db.insert(m.schema.users).values({ email: "internal@example.com", passwordHash: "x", plan: "internal", credits: 0 }).returning({ id: m.schema.users.id });
    expect(await m.spendCredits(m.db, i.id, 999, "free for the team")).toBe(true);
    expect(await m.creditBalance(m.db, i.id)).toBe(0);
  });

  it("a completed checkout makes the account Starter or Pro and paid up", async () => {
    const session = { mode: "subscription", client_reference_id: userId, customer: "cus_test", subscription: "sub_test", metadata: { plan: "pro" } };
    await m.applyStripeEvent(m.db, { type: "checkout.session.completed", data: { object: session } });
    const u = await userRow();
    expect(u.plan).toBe("pro");
    expect(u.stripeCustomerId).toBe("cus_test");
    expect(u.subscriptionStatus).toBe("active");
    expect(await m.siteLocked(m.db, siteId)).toBe(false);
  });

  it("a paid invoice sets the balance to the plan's monthly credits, once", async () => {
    const invoice = { id: "in_1", customer: "cus_test", billing_reason: "subscription_cycle", created: 1, lines: { data: [{ pricing: { price_details: { price: "price_pro" } } }] } };
    expect(await m.applyStripeEvent(m.db, { type: "invoice.paid", data: { object: invoice } })).toBe("applied");
    expect((await userRow()).credits).toBe(PLAN_CREDITS.pro);
    // Stripe sends events more than once: the same invoice changes nothing.
    await m.spendSiteCredits(m.db, siteId, 20, "some work");
    expect(await m.applyStripeEvent(m.db, { type: "invoice.paid", data: { object: invoice } })).toBe("ignored");
    expect((await userRow()).credits).toBe(PLAN_CREDITS.pro - 20);
    // The next month starts fresh: unused credits do not roll over.
    await m.applyStripeEvent(m.db, { type: "invoice.paid", data: { object: { ...invoice, id: "in_2" } } });
    expect((await userRow()).credits).toBe(PLAN_CREDITS.pro);
  });

  it("a paid account has a weekly share of its credits, and a top-up adds to this week", async () => {
    // Pro: 300 a month, 75 a week.
    await m.db.update(m.schema.users).set({ credits: PLAN_CREDITS.pro }).where(eq(m.schema.users.id, userId));
    // Start the week clean: earlier tests spent credits on this account while it was Free.
    await m.db.delete(m.schema.creditTransactions).where(and(eq(m.schema.creditTransactions.userId, userId), inArray(m.schema.creditTransactions.kind, ["spend", "refund", "topup", "admin"])));
    const before = await m.weeklyStatus(m.db, userId);
    expect(before.allowance).toBe(75);
    expect(before.remaining).toBe(75);
    for (let i = 0; i < 7; i++) expect(await m.spendSiteCredits(m.db, siteId, 10, "weekly work")).toBe(true);
    expect((await m.weeklyStatus(m.db, userId)).remaining).toBe(5);
    // 5 left this week: an article does not fit, though the month still has credits.
    expect(await m.spendSiteCredits(m.db, siteId, 10, "over the week")).toBe(false);
    expect(await m.siteCanAfford(m.db, siteId, 10)).toBe(false);
    await expect(m.requireSiteCredits(m.db, siteId, 10, "over the week")).rejects.toThrow(/used this week's 75 credits.*top-up/);
    // A top-up opens the week again, once per payment.
    expect(await m.grantTopup(m.db, userId, TOPUP.credits, "cs_topup_1")).toBe(true);
    expect(await m.grantTopup(m.db, userId, TOPUP.credits, "cs_topup_1")).toBe(false);
    expect(await m.siteCanAfford(m.db, siteId, 10)).toBe(true);
    expect(await m.spendSiteCredits(m.db, siteId, 10, "after top-up")).toBe(true);
    // The Stripe event for a paid top-up does the same.
    const session = { id: "cs_topup_2", mode: "payment", payment_status: "paid", client_reference_id: userId, metadata: { topup: String(TOPUP.credits) } };
    expect(await m.applyStripeEvent(m.db, { type: "checkout.session.completed", data: { object: session } })).toBe("applied");
    expect(await m.applyStripeEvent(m.db, { type: "checkout.session.completed", data: { object: session } })).toBe("ignored");
    expect(await m.applyStripeEvent(m.db, { type: "checkout.session.completed", data: { object: { ...session, id: "cs_unpaid", payment_status: "unpaid" } } })).toBe("ignored");
    // Leave the month's credits as the next tests expect.
    await m.db.update(m.schema.users).set({ credits: PLAN_CREDITS.pro }).where(eq(m.schema.users.id, userId));
  });

  it("Free accounts have no weekly limit", async () => {
    const [f] = await m.db.insert(m.schema.users).values({ email: "freeweek@example.com", passwordHash: "x" }).returning({ id: m.schema.users.id });
    expect((await m.weeklyStatus(m.db, f.id)).limited).toBe(false);
    expect(await m.spendCredits(m.db, f.id, 50, "all at once")).toBe(true);
  });

  it("ignores a proration invoice (it is not a new month)", async () => {
    const invoice = { id: "in_prorate", customer: "cus_test", billing_reason: "subscription_update", created: 2, lines: { data: [] } };
    expect(await m.applyStripeEvent(m.db, { type: "invoice.paid", data: { object: invoice } })).toBe("ignored");
  });

  it("a plan change in the Stripe portal changes the plan", async () => {
    const sub = { id: "sub_test", customer: "cus_test", status: "active", items: { data: [{ price: { id: "price_starter" } }] } };
    await m.applyStripeEvent(m.db, { type: "customer.subscription.updated", data: { object: sub } });
    expect((await userRow()).plan).toBe("starter");
  });

  it("a cancelled subscription locks the site, and AI work cannot be queued", async () => {
    const sub = { id: "sub_test", customer: "cus_test", status: "canceled" };
    await m.applyStripeEvent(m.db, { type: "customer.subscription.deleted", data: { object: sub } });
    expect((await userRow()).subscriptionStatus).toBe("canceled");
    expect(await m.siteLocked(m.db, siteId)).toBe(true);
    await expect(m.enqueue(m.db, siteId, "research")).rejects.toThrow(/locked until its subscription is paid again/);
  });

  it("paying again unlocks the site", async () => {
    const sub = { id: "sub_test", customer: "cus_test", status: "active" };
    await m.applyStripeEvent(m.db, { type: "customer.subscription.updated", data: { object: sub } });
    expect(await m.siteLocked(m.db, siteId)).toBe(false);
    await expect(m.enqueue(m.db, siteId, "research")).resolves.toEqual(expect.any(String));
  });

  it("accepts a webhook only with a valid Stripe signature", () => {
    const stripe = m.getStripe();
    const payload = JSON.stringify({ id: "evt_1", object: "event", type: "ping", data: { object: {} } });
    const header = stripe.webhooks.generateTestHeaderString({ payload, secret: "whsec_test_secret" });
    expect(stripe.webhooks.constructEvent(payload, header, "whsec_test_secret").type).toBe("ping");
    expect(() => stripe.webhooks.constructEvent(payload, header, "whsec_wrong")).toThrow();
  });
});
