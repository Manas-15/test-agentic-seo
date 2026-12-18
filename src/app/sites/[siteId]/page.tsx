import { daysAgo } from "@/lib/time";
import Link from "next/link";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireSite } from "@/lib/auth";
import { runJobAction } from "@/app/actions";
import { SubmitButton } from "@/components/forms";
import { Badge, Card, LinkButton, PageHeader, StatusBadge, timeAgo } from "@/components/ui";
import { Progress } from "@/components/ui/progress";
import { creditBalance, creditsExpireAt, weeklyStatus } from "@/lib/billing/credits";
import { PLAN_CREDITS, creditDaysLeft, creditsExpired } from "@/lib/credits";
import { loadSiteProgress } from "@/lib/site-progress";

export default async function Overview({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await requireSite(siteId);
  const db = await getDb();

  const counts = await db
    .select({ status: schema.tickets.status, n: sql<number>`count(*)`.mapWith(Number) })
    .from(schema.tickets)
    .where(eq(schema.tickets.siteId, site.id))
    .groupBy(schema.tickets.status);
  const count = (s: string) => counts.find((c) => c.status === s)?.n ?? 0;

  const publishedWeek = await db
    .select({ n: sql<number>`count(*)`.mapWith(Number) })
    .from(schema.tickets)
    .where(and(eq(schema.tickets.siteId, site.id), gt(schema.tickets.completedAt, daysAgo(7))));
  const credits = await creditBalance(db, site.ownerId);
  const [owner] = await db.select({ plan: schema.users.plan }).from(schema.users).where(eq(schema.users.id, site.ownerId)).limit(1);
  const unlimitedCredits = owner?.plan === "internal";
  // Used out of the plan's credits. An account holding more than its plan gives (a top-up) shows 0 used.
  const allowance = owner?.plan === "starter" || owner?.plan === "pro" ? PLAN_CREDITS[owner.plan] : PLAN_CREDITS.free;
  const creditsUsed = Math.max(0, allowance - credits);
  const week = await weeklyStatus(db, site.ownerId);
  // Free credits last 7 days from sign-up.
  const expiresAt = owner?.plan === "free" ? await creditsExpireAt(db, site.ownerId) : null;
  const expired = creditsExpired(expiresAt);
  const daysLeft = creditDaysLeft(expiresAt);
  const recent = await db
    .select({ id: schema.tickets.id, number: schema.tickets.number, title: schema.tickets.title, keyword: schema.tickets.keyword, status: schema.tickets.status, updatedAt: schema.tickets.updatedAt })
    .from(schema.tickets)
    .where(eq(schema.tickets.siteId, site.id))
    .orderBy(desc(schema.tickets.updatedAt))
    .limit(5);

  const { setup, required, doneCount } = (await loadSiteProgress(site.id))!;
  const optional = setup.filter((s) => !s.need);
  const next = required.find((s) => !s.ok);
  const NEXT_COPY: Record<string, { title: string; text: string }> = {
    "settings/business": { title: "Tell the app about your business", text: "Takes 3 minutes. The writer uses your answers, so articles sound like you." },
    "settings/conversions": { title: "Add a button or link for readers", text: "This is where articles send readers: your sign-up, contact or shop page." },
    "settings/integrations": { title: "Connect Google Search Console", text: "A free Google tool that shows how people find you. The app uses it to pick article ideas." },
  };
  const nextCopy = next ? NEXT_COPY[next.href] ?? { title: next.label, text: "Each step tells the app what to write and how to check it." } : null;
  const run = (type: "research" | "audit" | "conversions" | "inventory") => runJobAction.bind(null, site.id, type);
  const stat = "rounded-xl border border-border bg-card p-5";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Home"
        subtitle={`Everything for ${site.siteUrl.replace(/^https?:\/\//, "").replace(/\/$/, "")} at a glance.`}
        actions={
          <form action={run("research")}>
            <SubmitButton variant="secondary">Find new article ideas</SubmitButton>
          </form>
        }
      />

      {next && (
        <section className="rounded-xl border border-brand-200 bg-brand-50 p-6 dark:border-brand-900 dark:bg-brand-950">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-300">Your next step</p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight">{nextCopy!.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{nextCopy!.text}</p>
            </div>
            <LinkButton variant="primary" href={`/sites/${site.id}/${next.href}`}>
              Do this step
            </LinkButton>
          </div>
        </section>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link href={`/sites/${site.id}/board`} className={stat}>
          <div className="text-3xl font-semibold tabular-nums">{count("todo") + count("writing") + count("qa") + count("rewrite") + count("ready")}</div>
          <div className="text-sm text-muted-foreground">Articles waiting for you</div>
        </Link>
        <div className={stat}>
          <div className="text-3xl font-semibold tabular-nums">{publishedWeek[0]?.n ?? 0}</div>
          <div className="text-sm text-muted-foreground">Published this week</div>
        </div>
        <Link href={`/sites/${site.id}/board`} className={stat}>
          <div className={`text-3xl font-semibold tabular-nums ${count("needs_human") ? "text-amber-700 dark:text-amber-400" : ""}`}>{count("needs_human")}</div>
          <div className="text-sm text-muted-foreground">Needs your decision</div>
        </Link>
        <div className={`${stat} relative`}>
          {/* Whole card opens the cost history; the Upgrade button sits above it. */}
          <Link href={`/sites/${site.id}/usage`} aria-label="Open credit usage history" className="absolute inset-0 rounded-[inherit]" />
          <div className={`text-3xl font-semibold tabular-nums ${!unlimitedCredits && (expired || credits < 10) ? "text-amber-700 dark:text-amber-400" : ""}`}>
            {unlimitedCredits ? "Unlimited" : expired ? "Expired" : `${creditsUsed} / ${allowance}`}
          </div>
          <div className="text-sm text-muted-foreground">{unlimitedCredits
              ? "Credits"
              : expired
                ? "Free credits ended after 7 days. Choose a plan."
                : expiresAt
                  ? `Credits used (${credits} left) · ${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`
                  : week.limited
                    ? `Credits used (${credits} left) · ${week.remaining} left this week`
                    : `Credits used (${credits} left)`}</div>
          {!unlimitedCredits && (expired || credits < 10) && (
            <Link href="/account/plan" className="absolute right-4 top-4 z-10 rounded-md bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700">
              Upgrade plan
            </Link>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Set up" actions={<Badge color={doneCount === required.length ? "green" : "amber"}>{doneCount} of {required.length} done</Badge>}>
          <Progress value={(doneCount / required.length) * 100} className="mb-4 h-2" />
          <ul className="space-y-2 text-sm">
            {required.map((s) => (
              <li key={s.label} className="flex items-center justify-between gap-2 border-b border-border pb-2 last:border-0 last:pb-0">
                <span className="flex items-center gap-2">
                  <span className={s.ok ? "text-green-600" : "text-muted-foreground"}>{s.ok ? "✓" : "○"}</span>
                  {s.label}
                </span>
                {!s.ok && (
                  <Link href={`/sites/${site.id}/${s.href}`} className="font-medium text-brand-700 hover:underline">
                    Set up
                  </Link>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-4 rounded-lg border border-dashed border-border px-3 py-2 text-sm">
            <p className="text-muted-foreground">Optional extras (analytics, keyword sources)</p>
            <ul className="mt-2 space-y-2">
              {optional.map((s) => (
                <li key={s.label} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <span className={s.ok ? "text-green-600" : "text-muted-foreground"}>{s.ok ? "✓" : "○"}</span>
                    {s.label}
                  </span>
                  {!s.ok && (
                    <Link href={`/sites/${site.id}/${s.href}`} className="text-xs font-medium text-brand-700 hover:underline">
                      Set up
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </Card>

        <Card title="Recent tickets" actions={<Link className="text-xs text-brand-700 underline" href={`/sites/${site.id}/board`}>Open board</Link>}>
          {recent.length === 0 ? (
            <p className="text-sm text-muted-foreground">No tickets yet. Press <strong>Find new article ideas</strong> to start.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {recent.map((t) => (
                <li key={t.id} className="border-b border-border pb-1 last:border-0 last:pb-0">
                  <Link href={`/sites/${site.id}/tickets/${t.id}`} className="-mx-2 flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted">
                    <span className="w-7 shrink-0 text-xs tabular-nums text-muted-foreground">#{t.number}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{t.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">{t.keyword}</span>
                    </span>
                    <StatusBadge status={t.status} />
                    <span className="w-16 shrink-0 text-right text-xs text-muted-foreground">{timeAgo(t.updatedAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
