import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { getDb } from "@/db";
import { adminUsage } from "@/lib/admin-data";
import { KIND_LABEL, TASK_LABEL, fmtTokens } from "@/lib/usage";
import { AppShell } from "@/components/app-shell";
import { adminNav } from "@/components/app-nav";
import { UserFooter } from "@/components/user-footer";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CardTable, EmptyRow, PageHeader, usd } from "../admin-ui";

export const metadata: Metadata = { title: "Admin: AI usage" };

export default async function AdminUsagePage() {
  const user = await requireAdmin();
  const db = await getDb();
  const u = await adminUsage(db);
  const month = u.since.toISOString().slice(0, 7);

  return (
    <AppShell groups={adminNav()} title="Admin: AI usage" footer={<UserFooter name={user.name} email={user.email} admin />}>
      <div className="mx-auto w-full max-w-9xl space-y-6">
        <PageHeader title="AI usage" description={`Platform-wide, ${month} (UTC). Cost is estimated from the app's price table.`} />

        <CardTable title="By model">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Model</TableHead>
                <TableHead className="text-right">Calls</TableHead>
                <TableHead className="text-right">Input</TableHead>
                <TableHead className="text-right">Output</TableHead>
                <TableHead className="text-right">Cost</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {u.byModel.length === 0 ? <EmptyRow colSpan={5} text="No AI usage this month." /> : null}
              {u.byModel.map((r) => (
                <TableRow key={r.model}>
                  <TableCell className="font-medium">{r.model}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.calls}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtTokens(r.input)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtTokens(r.output)}</TableCell>
                  <TableCell className="text-right tabular-nums">{usd(r.cost)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardTable>

        <CardTable title="By job">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Job</TableHead>
                <TableHead className="text-right">Calls</TableHead>
                <TableHead className="text-right">Input</TableHead>
                <TableHead className="text-right">Output</TableHead>
                <TableHead className="text-right">Cost</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {u.byTask.length === 0 ? <EmptyRow colSpan={5} text="No AI jobs this month." /> : null}
              {u.byTask.map((r) => (
                <TableRow key={r.task}>
                  <TableCell className="font-medium">{TASK_LABEL[r.task] ?? r.task}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.calls}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtTokens(r.input)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtTokens(r.output)}</TableCell>
                  <TableCell className="text-right tabular-nums">{usd(r.cost)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardTable>

        <CardTable title="Searches and lookups">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Kind</TableHead>
                <TableHead className="text-right">Units</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {u.external.length === 0 ? <EmptyRow colSpan={2} text="No searches or lookups this month." /> : null}
              {u.external.map((r) => (
                <TableRow key={r.kind}>
                  <TableCell className="font-medium">{KIND_LABEL[r.kind] ?? r.kind}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.units}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardTable>
      </div>
    </AppShell>
  );
}
