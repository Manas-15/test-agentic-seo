import type { Metadata } from "next";
import { desc, isNotNull, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { adminEmailList, requireAdmin } from "@/lib/auth";
import { emailConfigured } from "@/lib/email";
import { AppShell } from "@/components/app-shell";
import { adminNav } from "@/components/app-nav";
import { UserFooter } from "@/components/user-footer";
import { ActionButton } from "@/components/forms";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CardTable, EmptyRow, PageHeader, day } from "../admin-ui";
import { dismissAlertAction, sendTestAlertAction } from "./actions";

export const metadata: Metadata = { title: "Alerts" };

export default async function AlertsPage() {
  const user = await requireAdmin();
  const db = await getDb();
  const sites = await db.select({ id: schema.sites.id, name: schema.sites.name }).from(schema.sites);
  const siteName = new Map(sites.map((s) => [s.id, s.name]));

  const open = (await db.select().from(schema.adminAlerts).where(isNull(schema.adminAlerts.resolvedAt)).orderBy(desc(schema.adminAlerts.createdAt))).sort(
    (a, b) => (a.severity === b.severity ? 0 : a.severity === "critical" ? -1 : 1),
  );
  const resolved = await db
    .select()
    .from(schema.adminAlerts)
    .where(isNotNull(schema.adminAlerts.resolvedAt))
    .orderBy(desc(schema.adminAlerts.resolvedAt))
    .limit(20);

  const emailNote = !emailConfigured()
    ? "Email is not set up, so alerts are only shown here. Set EMAIL_PROVIDER, its key and EMAIL_FROM."
    : adminEmailList().length === 0
      ? "No admin email is set (ADMIN_EMAILS), so no one is emailed."
      : `New alerts are emailed to ${adminEmailList().length} admin${adminEmailList().length === 1 ? "" : "s"} in one summary every 30 minutes.`;

  return (
    <AppShell groups={adminNav()} title="Alerts" footer={<UserFooter name={user.name} email={user.email} admin />}>
      <div className="mx-auto w-full max-w-9xl space-y-6">
        <PageHeader title="Alerts" description={`Problems to act on: failed jobs, AI provider errors, AI budgets, sites with issues, and the worker. ${emailNote}`} />
        <div>
          <ActionButton run={sendTestAlertAction}>Send a test alert</ActionButton>
        </div>

        <CardTable title={`Open (${open.length})`} description="Critical first. Dismiss an alert once you have dealt with it. Problems that are still there raise it again.">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Severity</TableHead>
                <TableHead>Alert</TableHead>
                <TableHead>Detail</TableHead>
                <TableHead>First raised</TableHead>
                <TableHead>Emailed</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {open.length === 0 ? (
                <EmptyRow colSpan={6} text="No open alerts. Everything is running." />
              ) : (
                open.map((a) => (
                  <TableRow key={a.id} className="align-top">
                    <TableCell>
                      <Badge variant={a.severity === "critical" ? "destructive" : "secondary"}>{a.severity}</Badge>
                    </TableCell>
                    <TableCell className="max-w-xs whitespace-normal">
                      <div className="font-medium">{a.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {a.siteId ? siteName.get(a.siteId) ?? "Deleted site" : "Platform"} · {a.kind}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-md whitespace-normal text-xs text-muted-foreground">{a.detail}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs">{day(a.createdAt)}</TableCell>
                    <TableCell className="text-xs">{a.emailedAt ? "Yes" : "No"}</TableCell>
                    <TableCell className="text-right">
                      <ActionButton run={dismissAlertAction.bind(null, a.id)}>Dismiss</ActionButton>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardTable>

        <CardTable title="Dismissed recently" description="The last 20.">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Alert</TableHead>
                <TableHead>Site</TableHead>
                <TableHead>Dismissed</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {resolved.length === 0 ? (
                <EmptyRow colSpan={3} text="Nothing dismissed yet." />
              ) : (
                resolved.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="max-w-md whitespace-normal">{a.title}</TableCell>
                    <TableCell className="text-xs">{a.siteId ? siteName.get(a.siteId) ?? "Deleted site" : "Platform"}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs">{day(a.resolvedAt)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardTable>
      </div>
    </AppShell>
  );
}
