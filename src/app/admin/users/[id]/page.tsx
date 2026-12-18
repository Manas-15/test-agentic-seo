import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { getDb } from "@/db";
import { adminUserDetail } from "@/lib/admin-data";
import { KIND_LABEL, TASK_LABEL, fmtTokens } from "@/lib/usage";
import { AppShell } from "@/components/app-shell";
import { adminNav } from "@/components/app-nav";
import { UserFooter } from "@/components/user-footer";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CardTable, EmptyRow, PageHeader, StatCard, day, usd } from "../../admin-ui";

export const metadata: Metadata = { title: "Admin: account usage" };

type Row = { key: string; calls: number; input: number; output: number; cost: number };

function UsageTable({ title, first, rows, label, empty }: { title: string; first: string; rows: Row[]; label?: (k: string) => string; empty: string }) {
  return (
    <CardTable title={title}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{first}</TableHead>
            <TableHead className="text-right">Calls</TableHead>
            <TableHead className="text-right">Input</TableHead>
            <TableHead className="text-right">Output</TableHead>
            <TableHead className="text-right">Cost</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? <EmptyRow colSpan={5} text={empty} /> : null}
          {rows.map((r) => (
            <TableRow key={r.key}>
              <TableCell className="font-medium">{label ? label(r.key) : r.key}</TableCell>
              <TableCell className="text-right tabular-nums">{r.calls}</TableCell>
              <TableCell className="text-right tabular-nums">{fmtTokens(r.input)}</TableCell>
              <TableCell className="text-right tabular-nums">{fmtTokens(r.output)}</TableCell>
              <TableCell className="text-right tabular-nums">{usd(r.cost)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </CardTable>
  );
}

export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  const { id } = await params;
  const db = await getDb();
  const d = await adminUserDetail(db, id);
  if (!d) notFound();
  const { user } = d;

  return (
    <AppShell groups={adminNav()} title="Admin: account usage" footer={<UserFooter name={admin.name} email={admin.email} admin />}>
      <div className="mx-auto w-full max-w-9xl space-y-6">
        <Link href="/admin/users" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline">
          <ArrowLeft className="size-4" /> Accounts
        </Link>
        <PageHeader title={user.email} description={`${user.plan} plan · joined ${day(user.createdAt)} · ${user.credits} credits left. Cost is estimated from the app's price table.`} />

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard title="AI spend, all time" value={usd(d.total.cost)} />
          <StatCard title="AI calls, all time" value={fmtTokens(d.total.calls)} />
          <StatCard title="AI spend, this month" value={usd(d.monthTotal.cost)} />
          <StatCard title="AI calls, this month" value={fmtTokens(d.monthTotal.calls)} />
        </div>

        <UsageTable title="By job" first="Job" rows={d.byTask} label={(k) => TASK_LABEL[k] ?? k} empty="No AI usage yet." />
        <UsageTable title="By model" first="Model" rows={d.byModel} empty="No AI usage yet." />
        <UsageTable title="By site" first="Site" rows={d.bySite.map((s) => ({ ...s, key: s.name }))} empty="No AI usage yet." />

        <CardTable title="Searches and lookups">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Kind</TableHead>
                <TableHead className="text-right">Units</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {d.external.length === 0 ? <EmptyRow colSpan={2} text="None yet." /> : null}
              {d.external.map((r) => (
                <TableRow key={r.kind}>
                  <TableCell className="font-medium">{KIND_LABEL[r.kind] ?? r.kind}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.units}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardTable>

        <CardTable
          title={
            <>
              Credit history <span className="font-normal text-muted-foreground">(latest 30 changes)</span>
            </>
          }
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Kind</TableHead>
                <TableHead>Note</TableHead>
                <TableHead className="text-right">Change</TableHead>
                <TableHead className="text-right">Balance</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {d.credits.length === 0 ? <EmptyRow colSpan={5} text="No credit changes." /> : null}
              {d.credits.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="whitespace-nowrap">{day(c.createdAt)}</TableCell>
                  <TableCell className="capitalize">{c.kind}</TableCell>
                  <TableCell className="text-muted-foreground">{c.note}</TableCell>
                  <TableCell className="text-right tabular-nums">{c.delta > 0 ? `+${c.delta}` : c.delta}</TableCell>
                  <TableCell className="text-right tabular-nums">{c.balanceAfter}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardTable>
      </div>
    </AppShell>
  );
}
