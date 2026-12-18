import type { Metadata } from "next";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { PLAN_LABEL, entitlements, monthStart } from "@/lib/plans";
import { CREDIT_COST, FREE_CREDITS_DAYS, KIND_LABEL, PLAN_CREDITS, PLAN_PRICE, TOPUP, creditDaysLeft, creditsExpired, isUpgrade, upgradeTargets, type CreditKind } from "@/lib/credits";
import { billingLocked } from "@/lib/billing/rules";
import { billingConfigured } from "@/lib/billing/stripe";
import { recentTransactions, spentThisMonthBySite, weeklyStatus } from "@/lib/billing/credits";
import { openBillingPortalAction, startCheckoutAction, startTopupAction } from "./actions";
import { AppShell } from "@/components/app-shell";
import { accountNav } from "@/components/app-nav";
import { UserFooter } from "@/components/user-footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { timeAgo } from "@/components/ui";
import { fmtDate } from "@/lib/date-format";

export const metadata: Metadata = { title: "Plan and usage" };

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ billing?: string }> }) {
  const { billing } = await searchParams;
  const user = await requireUser();
  const db = await getDb();
  const [u] = await db
    .select({
      plan: schema.users.plan,
      credits: schema.users.credits,
      creditsExpireAt: schema.users.creditsExpireAt,
      siteLimitOverride: schema.users.siteLimitOverride,
      webSearchOverride: schema.users.webSearchOverride,
      stripeCustomerId: schema.users.stripeCustomerId,
      subscriptionStatus: schema.users.subscriptionStatus,
    })
    .from(schema.users)
    .where(eq(schema.users.id, user.id))
    .limit(1);
  const ent = entitlements(u);
  const locked = billingLocked({ plan: u.plan, stripeCustomerId: u.stripeCustomerId, subscriptionStatus: u.subscriptionStatus });
  const paidUp = u.subscriptionStatus === "active" || u.subscriptionStatus === "trialing";
  const sites = await db.select({ id: schema.sites.id, name: schema.sites.name }).from(schema.sites).where(eq(schema.sites.ownerId, user.id));
  const spent = await spentThisMonthBySite(db, user.id, monthStart());
  const history = await recentTransactions(db, user.id, 20);
  const unlimited = ent.plan === "internal";
  const allowance = ent.plan === "starter" || ent.plan === "pro" ? PLAN_CREDITS[ent.plan] : PLAN_CREDITS.free;
  const expired = ent.plan === "free" && creditsExpired(u.creditsExpireAt);
  const daysLeft = ent.plan === "free" ? creditDaysLeft(u.creditsExpireAt) : 0;
  const shown = expired ? 0 : u.credits;
  const week = await weeklyStatus(db, user.id);
  const weekOut = week.limited && week.remaining < CREDIT_COST.article;
  const low = !unlimited && (shown < CREDIT_COST.article || weekOut);
  const ups = upgradeTargets(ent.plan);
  const isPaid = ent.plan === "starter" || ent.plan === "pro";
  const siteName = new Map(sites.map((s) => [s.id, s.name]));
  const canBuy = billingConfigured() && ent.plan !== "internal";

  const tiers = [
    { id: "starter" as const, name: "Starter", price: PLAN_PRICE.starter, credits: PLAN_CREDITS.starter },
    { id: "pro" as const, name: "Pro", price: PLAN_PRICE.pro, credits: PLAN_CREDITS.pro },
  ];

  return (
    <AppShell groups={accountNav()} title="Plan and usage" footer={<UserFooter name={user.name} email={user.email} />}>
      <div className="mx-auto w-full space-y-6">
        {/* max-w-3xl */}
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Plan and usage</h1>
          <p className="mt-1 text-sm text-muted-foreground">Your credits, what used them, and your plan.</p>
        </div>
        {billing === "failed" && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">We could not open the payment page. Nothing was charged. Try again in a moment, and if it keeps happening contact support.</p>}

        <Card>
          <CardHeader>
            <CardTitle>Credits</CardTitle>
            <CardDescription>
              {unlimited
                ? "This account is not charged and has no credit limit."
                : ent.plan === "free"
                  ? expired
                    ? `Your ${PLAN_CREDITS.free} free credits ended after ${FREE_CREDITS_DAYS} days. Choose a plan to keep going.`
                    : `The Free plan gave you ${PLAN_CREDITS.free} credits once, to use within ${FREE_CREDITS_DAYS} days of sign-up${daysLeft ? ` (${daysLeft} ${daysLeft === 1 ? "day" : "days"} left)` : ""}. Upgrade for credits every month.`
                  : `Your ${PLAN_LABEL[ent.plan]} plan gives ${allowance} credits each month, shared as ${week.allowance ?? 0} a week. Used up your week? Add a top-up. Unused credits do not roll over.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
              <div>
                <div className="text-4xl font-semibold tabular-nums">{unlimited ? "Unlimited" : shown}</div>
                <div className="text-xs text-muted-foreground">credits left</div>
              </div>
              {week.limited && (
                <div>
                  <div className="text-4xl font-semibold tabular-nums">{week.remaining}</div>
                  <div className="text-xs text-muted-foreground">
                    of {week.allowance + week.topups} credits left this week{week.weekEnd ? ` · renews ${fmtDate(week.weekEnd)}` : " · until your next payment"}
                  </div>
                </div>
              )}
              {!unlimited && (
                <div className="text-xs text-muted-foreground">
                  A prompt check costs {CREDIT_COST.promptCheck} credit. A new article costs {CREDIT_COST.article}. Keyword research, site audits, Search Console pulls and revising a draft are free.
                </div>
              )}
            </div>
            {low && (
              <div className="space-y-3 rounded-md bg-amber-50 px-3 py-3 text-amber-900">
                <p>
                  {expired
                    ? "Your free credits have expired. Prompt checks and new articles are paused until you choose a plan."
                    : weekOut && shown >= CREDIT_COST.article
                      ? `You have used this week's ${week.allowance} credits. New articles and prompt checks wait for next week, or add a top-up for this week.`
                      : shown === 0
                        ? "You are out of credits. New articles and prompt checks wait until you upgrade or add credits."
                        : "Your credits are running low. Not enough for another article."}
                </p>
                {(ups.length > 0 || isPaid) && canBuy && (
                  <div className="flex flex-wrap gap-2">
                    {ups.length > 0 && (
                      <Link href="/pricing" className="inline-flex h-8 items-center rounded-md bg-brand-600 px-3 text-sm font-medium text-white hover:bg-brand-700">
                        Upgrade plan
                      </Link>
                    )}
                    {isPaid && (
                      <form action={startTopupAction}>
                        <Button type="submit" size="sm" variant="outline">
                          Add {TOPUP.credits} credits for ${TOPUP.priceUsd}
                        </Button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            )}
            {isPaid && !low && canBuy && (
              <form action={startTopupAction}>
                <Button type="submit" size="sm" variant="outline">
                  Top up this week: {TOPUP.credits} credits for ${TOPUP.priceUsd}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Billing</CardTitle>
            <CardDescription>
              {ent.plan === "internal" && "This account is not charged."}
              {ent.plan !== "internal" && paidUp && "Your subscription is paid up. Stripe charges the card on file each month, and taxes are added at checkout."}
              {ent.plan !== "internal" && !paidUp && u.stripeCustomerId && `Your subscription is ${u.subscriptionStatus ?? "not active"}.`}
              {ent.plan !== "internal" && !u.stripeCustomerId && "No subscription yet. The Free plan needs no card."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {locked && (
              <p className="rounded-md bg-amber-50 px-3 py-2 text-amber-900">
                Your sites are locked until the subscription is paid again. AI work stops. Your articles and data stay visible.
              </p>
            )}
            {ent.plan !== "internal" && (
              <div className="grid gap-3 sm:grid-cols-3">
                <div className={`rounded-md border px-4 py-3 ${ent.plan === "free" ? "border-brand-500 bg-brand-50" : "border-border"}`}>
                  <div className="flex items-baseline justify-between">
                    <div className="font-semibold">Free</div>
                    <div className="tabular-nums">$0</div>
                  </div>
                  <div className="mt-0.5 text-xs text-muted-foreground">{PLAN_CREDITS.free} credits for {FREE_CREDITS_DAYS} days</div>
                  <Button type="button" size="sm" variant="outline" disabled className="mt-3">
                    {ent.plan === "free" ? "Your plan" : "Free plan"}
                  </Button>
                </div>
                {tiers.map((t) => {
                  const current = ent.plan === t.id && paidUp;
                  const canUp = isUpgrade(ent.plan, t.id);
                  const resub = isPaid && !paidUp && ent.plan === t.id;
                  const open = canUp || resub;
                  return (
                    <div key={t.id} className={`rounded-md border px-4 py-3 ${current ? "border-brand-500 bg-brand-50" : "border-border"}`}>
                      <div className="flex items-baseline justify-between">
                        <div className="font-semibold">{t.name}</div>
                        <div className="tabular-nums">${t.price}/month</div>
                      </div>
                      <div className="mt-0.5 text-xs text-muted-foreground">{t.credits} credits a month, any number of sites</div>
                      <form action={startCheckoutAction} className="mt-3">
                        <input type="hidden" name="plan" value={t.id} />
                        <Button type="submit" size="sm" variant={open ? "default" : "outline"} disabled={!open || !canBuy}>
                          {current ? "Your plan" : !open ? "Lower plan" : !canBuy ? "Not open yet" : resub ? `Resubscribe to ${t.name}` : ent.plan === "free" ? `Choose ${t.name}` : `Upgrade to ${t.name}`}
                        </Button>
                      </form>
                    </div>
                  );
                })}
              </div>
            )}
            {!canBuy && ent.plan !== "internal" && (
              <p className="text-xs text-muted-foreground">
                Checkout is not open yet because Stripe is not set up (see docs/stripe-setup.md). The buttons turn on once the Stripe keys and prices are in the environment.
              </p>
            )}
            <p className="text-xs">
              <Link href="/pricing" className="text-brand-700 underline">
                Compare all plans on the pricing page
              </Link>
            </p>
            {/* Stripe's portal is empty until the person has paid, so only offer it once there is a subscription. */}
            {u.stripeCustomerId && (isPaid || u.subscriptionStatus) && (
              <form action={openBillingPortalAction}>
                <Button type="submit" variant="outline">
                  Manage billing
                </Button>
              </form>
            )}
            <p className="text-xs text-muted-foreground">An upgrade adds the extra credits at once. You can only move up to a higher plan here.{isPaid || u.subscriptionStatus ? " To lower or cancel, use Manage billing." : ""}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Used this month, by site</CardTitle>
            <CardDescription>Credits spent on prompt checks and new articles since the 1st (UTC).</CardDescription>
          </CardHeader>
          <CardContent className="px-2 pb-2">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Site</TableHead>
                    <TableHead className="text-right">Credits used</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sites.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={2} className="py-6 text-center text-sm text-muted-foreground">
                        No sites yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    sites.map((s) => (
                      <TableRow key={s.id}>
                        <TableCell>{s.name}</TableCell>
                        <TableCell className="text-right tabular-nums">{spent.get(s.id) ?? 0}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Credit history</CardTitle>
            <CardDescription>The last 20 changes to your balance.</CardDescription>
          </CardHeader>
          <CardContent className="px-2 pb-2">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>When</TableHead>
                    <TableHead>What</TableHead>
                    <TableHead className="text-right">Credits</TableHead>
                    <TableHead className="text-right">Balance</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {history.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="py-6 text-center text-sm text-muted-foreground">
                        Nothing yet. Credits used by prompt checks and articles show here.
                      </TableCell>
                    </TableRow>
                  ) : (
                    history.map((t) => (
                      <TableRow key={t.id}>
                        <TableCell className="whitespace-nowrap text-muted-foreground">{timeAgo(t.createdAt)}</TableCell>
                        <TableCell className="whitespace-normal">
                          <div>{KIND_LABEL[t.kind as CreditKind] ?? t.kind}</div>
                          <div className="text-xs text-muted-foreground">
                            {t.note}
                            {t.siteId && siteName.get(t.siteId) ? ` · ${siteName.get(t.siteId)}` : ""}
                          </div>
                        </TableCell>
                        <TableCell className={`text-right tabular-nums ${t.delta < 0 ? "" : "text-emerald-700"}`}>{t.delta > 0 ? `+${t.delta}` : t.delta}</TableCell>
                        <TableCell className="text-right tabular-nums">{t.balanceAfter}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
