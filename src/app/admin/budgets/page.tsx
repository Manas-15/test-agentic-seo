import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { monthlyAiSpendUsd, weeklyAiSpendUsd } from "@/lib/ai-prices";
import { AppShell } from "@/components/app-shell";
import { adminNav } from "@/components/app-nav";
import { UserFooter } from "@/components/user-footer";
import { ActionForm } from "@/components/forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader, usd } from "../admin-ui";
import { setSiteBudgetAction } from "./actions";

export const metadata: Metadata = { title: "AI budgets" };

function Meter({ spent, cap, label }: { spent: number; cap: number; label: string }) {
  const pct = cap > 0 ? Math.min(100, (spent / cap) * 100) : 0;
  const full = spent >= cap;
  return (
    <div>
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{label}</span>
        <span className={`tabular-nums ${full ? "font-semibold text-red-700" : ""}`}>
          {usd(spent)} of {usd(cap)}
          {full ? " · used up" : ""}
        </span>
      </div>
      <div className="mt-1 h-1.5 rounded bg-muted">
        <div className={`h-1.5 rounded ${full ? "bg-red-500" : "bg-brand-500"}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default async function BudgetsPage() {
  const user = await requireAdmin();
  const db = await getDb();
  const sites = await db
    .select({
      id: schema.sites.id,
      name: schema.sites.name,
      siteUrl: schema.sites.siteUrl,
      monthly: schema.sites.aiMonthlyBudgetUsd,
      weekly: schema.sites.aiWeeklyBudgetUsd,
      ownerEmail: schema.users.email,
    })
    .from(schema.sites)
    .innerJoin(schema.users, eq(schema.users.id, schema.sites.ownerId))
    .orderBy(schema.sites.name);

  const spend = await Promise.all(sites.map(async (s) => ({ id: s.id, week: await weeklyAiSpendUsd(db, s.id), month: await monthlyAiSpendUsd(db, s.id) })));
  const byId = new Map(spend.map((s) => [s.id, s]));

  return (
    <AppShell groups={adminNav()} title="AI budgets" footer={<UserFooter name={user.name} email={user.email} admin />}>
      <div className="mx-auto w-full max-w-9xl">
        <PageHeader
          title="AI budgets"
          description="Each site has a weekly and a monthly estimate of real AI cost. Going over raises an alert here but does not stop jobs: credits are the only limit on usage. Site owners cannot change these."
        />
        {sites.length === 0 ? (
          <p className="text-sm text-muted-foreground">No sites yet.</p>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {sites.map((s) => {
              const sp = byId.get(s.id);
              return (
                <Card key={s.id}>
                  <CardHeader>
                    <CardTitle className="text-base">{s.name}</CardTitle>
                    <CardDescription className="truncate">
                      {s.siteUrl} · owner {s.ownerEmail}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <Meter spent={sp?.week ?? 0} cap={s.weekly} label="This week (last 7 days)" />
                    <Meter spent={sp?.month ?? 0} cap={s.monthly} label="This month" />
                    <ActionForm action={setSiteBudgetAction.bind(null, s.id)} submitLabel="Save caps">
                      <div className="grid grid-cols-2 gap-3">
                        <label className="block text-sm">
                          <span className="mb-1 block text-xs text-muted-foreground">Weekly cap (USD)</span>
                          <Input name="weekly" type="number" min={0.01} step="0.01" defaultValue={s.weekly} required />
                        </label>
                        <label className="block text-sm">
                          <span className="mb-1 block text-xs text-muted-foreground">Monthly cap (USD)</span>
                          <Input name="monthly" type="number" min={0.01} step="0.01" defaultValue={s.monthly} required />
                        </label>
                      </div>
                    </ActionForm>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
        <p className="mt-6 text-xs text-muted-foreground">
          New sites start at $1 a week and $5 a month. Alerts are raised when a job starts. Amounts are estimates from the
          token prices in the app.
        </p>
      </div>
    </AppShell>
  );
}
