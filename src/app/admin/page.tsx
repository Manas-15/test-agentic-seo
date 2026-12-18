import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { getDb } from "@/db";
import { adminOverview } from "@/lib/admin-data";
import { fmtTokens } from "@/lib/usage";
import { AppShell } from "@/components/app-shell";
import { adminNav } from "@/components/app-nav";
import { UserFooter } from "@/components/user-footer";
import { CardTable, PageHeader, StatCard, day, inr, usd } from "./admin-ui";

export const metadata: Metadata = { title: "Admin" };

export default async function AdminPage() {
  const user = await requireAdmin();
  const db = await getDb();
  const o = await adminOverview(db);
  const month = o.since.toISOString().slice(0, 7);

  return (
    <AppShell groups={adminNav()} title="Admin" footer={<UserFooter name={user.name} email={user.email} admin />}>
      <div className="mx-auto w-full max-w-9xl">
        <PageHeader title="Admin overview" description="Platform-wide numbers. Usage counts from the start of this month (UTC)." />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard title="Accounts" value={String(o.users)} hint={`${o.newUsers} new in the last 7 days`} href="/admin/users" />
          <StatCard title="Sites" value={String(o.sites)} hint={`${o.articles} articles written`} href="/admin/sites" />
          <StatCard
            title={`AI spend (${month})`}
            value={
              <>
                {usd(o.spend)} <span className="text-base font-medium text-muted-foreground">({inr(o.spend)})</span>
              </>
            }
            hint="Estimated from the app's token prices"
            href="/admin/usage"
          />
          <StatCard title={`AI calls (${month})`} value={fmtTokens(o.calls)} href="/admin/usage" />
          <StatCard title="Open alerts" value={String(o.openAlerts)} hint={o.openAlerts ? "Need a look" : "All clear"} href="/admin/alerts" />
          <StatCard title="Open support" value={String(o.openTickets)} hint="Tickets not yet closed" href="/admin/support" />
          <StatCard title="Waitlist" value={String(o.waiting)} hint="Waiting for approval" href="/admin/waitlist" />
          <StatCard title="Jobs" value={String(o.runningJobs)} hint={`${o.failedJobs} failed in the last 7 days`} href="/admin/alerts" />
        </div>
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <CardTable title="Accounts by plan" description={o.disabled ? `${o.disabled} disabled` : undefined}>
            <table className="w-full text-sm">
              <tbody>
                {["free", "starter", "pro", "internal"].map((p) => (
                  <tr key={p} className="border-t first:border-t-0">
                    <td className="px-2 py-2 capitalize">{p}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{o.planCounts[p] ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardTable>
          <CardTable
            title="Newest accounts"
            action={
              <Link
                href="/admin/users"
                className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
              >
                View all
                <ArrowRight className="size-3.5" />
              </Link>
            }
          >
            <table className="w-full text-sm">
              <tbody>
                {o.recentUsers.map((r) => (
                  <tr key={r.id} className="border-t first:border-t-0">
                    <td className="px-2 py-2">{r.email}</td>
                    <td className="px-2 py-2 capitalize text-muted-foreground">{r.plan}</td>
                    <td className="px-2 py-2 text-right tabular-nums text-muted-foreground">{day(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardTable>
        </div>
      </div>
    </AppShell>
  );
}
