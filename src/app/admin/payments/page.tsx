import type { Metadata } from "next";
import { getDb } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { adminUsers } from "@/lib/admin-data";
import { PLAN_LABEL, entitlements, monthlyCharge, type Plan } from "@/lib/plans";
import { AppShell } from "@/components/app-shell";
import { adminNav } from "@/components/app-nav";
import { UserFooter } from "@/components/user-footer";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CardTable, EmptyRow, PageHeader, StatCard, usd } from "../admin-ui";

export const metadata: Metadata = { title: "Admin: payments" };

export default async function AdminPaymentsPage() {
  const user = await requireAdmin();
  const db = await getDb();
  const rows = (await adminUsers(db)).map((r) => {
    const ent = entitlements(r);
    const charge = monthlyCharge(ent.plan);
    return { ...r, charge, plan: ent.plan };
  });

  const byPlan: Record<Plan, number> = { free: 0, starter: 0, pro: 0, internal: 0 };
  for (const r of rows) byPlan[r.plan] += 1;
  const estimate = rows.reduce((n, r) => n + r.charge, 0);
  const paying = rows.filter((r) => r.charge > 0);

  return (
    <AppShell groups={adminNav()} title="Admin: payments" footer={<UserFooter name={user.name} email={user.email} admin />}>
      <div className="mx-auto w-full max-w-9xl space-y-6">
        <PageHeader
          title="Payments"
          description="Plan mix and the monthly charge each account would owe. No payment provider is connected yet, so nothing is billed or collected from this page."
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard title="Estimated monthly revenue" value={usd(estimate)} hint="Per-site plan, with the site discount" />
          <StatCard title="Paying accounts" value={String(paying.length)} />
          <StatCard title="Free accounts" value={String(byPlan.free)} />
          <StatCard title="Internal (no charge)" value={String(byPlan.internal)} hint="Unlimited sites, not billed" />
        </div>
        <CardTable title="Charges by account">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Account</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead className="text-right">Sites</TableHead>
                <TableHead className="text-right">Monthly charge</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? <EmptyRow colSpan={4} text="No accounts yet." /> : null}
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>{r.email}</TableCell>
                  <TableCell>{PLAN_LABEL[r.plan]}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.sites}</TableCell>
                  <TableCell className="text-right tabular-nums">{usd(r.charge)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardTable>
      </div>
    </AppShell>
  );
}
