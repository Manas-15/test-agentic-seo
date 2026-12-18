import type { Metadata } from "next";
import { getDb } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { lifecycleMode } from "@/lib/lifecycle/config";
import { lifecycleStats } from "@/lib/lifecycle/stats";
import { digestStats } from "@/lib/digest/stats";
import { AppShell } from "@/components/app-shell";
import { adminNav } from "@/components/app-nav";
import { UserFooter } from "@/components/user-footer";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CardTable, EmptyRow, PageHeader, StatCard } from "../admin-ui";
import { enrollExistingFreeUsersAction } from "./actions";

export const metadata: Metadata = { title: "Admin: onboarding emails" };

const pct = (n: number | null) => (n == null ? "–" : `${(n * 100).toFixed(1)}%`);
const when = (d: Date | null) => (d ? new Date(d).toISOString().replace("T", " ").slice(0, 16) : "–");

const STATUS_LABEL: Record<string, string> = {
  pending: "Waiting",
  sending: "Sending",
  sent: "Sent",
  failed: "Failed",
  skipped: "Skipped (late)",
  suppressed: "Held (opted out or not Free)",
};

export default async function AdminLifecyclePage() {
  const user = await requireAdmin();
  const db = await getDb();
  const mode = lifecycleMode();
  const { totals, steps, recent } = await lifecycleStats(db);
  const digest = await digestStats(db);

  return (
    <AppShell groups={adminNav()} title="Admin: onboarding emails" footer={<UserFooter name={user.name} email={user.email} admin />}>
      <div className="mx-auto w-full max-w-9xl space-y-6">
        <PageHeader
          title="Onboarding emails"
          description="A welcome email on sign-up, then one tips email a day for 7 days. Opens and clicks are counted per send."
        />

        {mode === "off" ? (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            <strong>Sending is off.</strong> New sign-ups get their steps, but no email goes out. Set <code>LIFECYCLE_EMAIL_MODE</code> to{" "}
            <code>log</code> (development: prints to the console) or <code>live</code> (sends through your email provider; also needs{" "}
            <code>LIFECYCLE_POSTAL_ADDRESS</code>).
          </div>
        ) : (
          <div className="rounded-lg border border-gray-200 bg-white p-4 text-sm">
            Mode: <strong>{mode === "live" ? "live (sending to real accounts)" : "log (printed to the server console)"}</strong>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard title="Sent" value={String(totals.sent)} hint={`${totals.enrolledAccounts} accounts enrolled`} />
          <StatCard title="Opens" value={String(totals.opens)} hint={`${totals.opened} sends opened · open rate ${pct(totals.openRate)}`} />
          <StatCard title="Clicks" value={String(totals.clicks)} hint={`${totals.clicked} sends clicked · click rate ${pct(totals.clickRate)}`} />
          <StatCard title="Waiting / failed" value={`${totals.pending} / ${totals.failed}`} hint={`${totals.held} held or skipped`} />
        </div>

        <CardTable
          title="Per step"
          description="Open and click rates are shares of the sent emails in that step. Opens include mail apps that load images on their own, so they are an upper bound."
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Step</TableHead>
                <TableHead>Subject</TableHead>
                <TableHead className="text-right">Sent</TableHead>
                <TableHead className="text-right">Opens</TableHead>
                <TableHead className="text-right">Open rate</TableHead>
                <TableHead className="text-right">Clicks</TableHead>
                <TableHead className="text-right">Click rate</TableHead>
                <TableHead className="text-right">Waiting</TableHead>
                <TableHead className="text-right">Failed</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {steps.map((s) => (
                <TableRow key={s.key}>
                  <TableCell>
                    {s.key} <span className="text-xs text-muted-foreground">day {s.day}</span>
                  </TableCell>
                  <TableCell className="max-w-xs truncate">{s.subject}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.sent}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.opens}</TableCell>
                  <TableCell className="text-right tabular-nums">{pct(s.openRate)}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.clicks}</TableCell>
                  <TableCell className="text-right tabular-nums">{pct(s.clickRate)}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.pending}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.failed}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardTable>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard title="Digests sent" value={String(digest.totals.sent)} hint={`${digest.totals.accounts} accounts got one`} />
          <StatCard title="Digest opens" value={String(digest.totals.opens)} hint={`${digest.totals.opened} sends opened · open rate ${pct(digest.totals.openRate)}`} />
          <StatCard title="Digest clicks" value={String(digest.totals.clicks)} hint={`${digest.totals.clicked} sends clicked · click rate ${pct(digest.totals.clickRate)}`} />
          <StatCard title="Digest waiting / failed" value={`${digest.totals.pending} / ${digest.totals.failed}`} hint={`${digest.totals.held} held or skipped`} />
        </div>

        <CardTable
          title="Account digest"
          description="One email a week per account (Monday, 07:00 IST / 01:30 UTC), or one a day (07:00 IST) for accounts that chose daily. Held when the account turned the digest off. Opens and clicks as above."
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Account</TableHead>
                <TableHead>Period</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Sent</TableHead>
                <TableHead>Via</TableHead>
                <TableHead className="text-right">Opens</TableHead>
                <TableHead className="text-right">Clicks</TableHead>
                <TableHead>Note</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {digest.recent.length === 0 ? <EmptyRow colSpan={8} text="No digests yet. They are queued when sending is on (log or live)." /> : null}
              {digest.recent.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>{r.email}</TableCell>
                  <TableCell>{r.step.replace(/^digest-/, "")}</TableCell>
                  <TableCell>{STATUS_LABEL[r.status] ?? r.status}</TableCell>
                  <TableCell>{when(r.sentAt ?? r.dueAt)}</TableCell>
                  <TableCell>{r.transport ?? "–"}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.opens}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.clicks}</TableCell>
                  <TableCell className="max-w-xs truncate text-xs text-muted-foreground">{r.error ?? ""}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardTable>

        <CardTable title="Recent sends" description="The 100 most recent, by send time (or due time while waiting).">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Account</TableHead>
                <TableHead>Step</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Sent</TableHead>
                <TableHead>Via</TableHead>
                <TableHead className="text-right">Opens</TableHead>
                <TableHead className="text-right">Clicks</TableHead>
                <TableHead>Note</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recent.length === 0 ? <EmptyRow colSpan={8} text="No emails yet. Sign-ups appear here, with their due times." /> : null}
              {recent.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>{r.email}</TableCell>
                  <TableCell>{r.step}</TableCell>
                  <TableCell>{STATUS_LABEL[r.status] ?? r.status}</TableCell>
                  <TableCell>{when(r.sentAt ?? r.dueAt)}</TableCell>
                  <TableCell>{r.transport ?? "–"}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.opens}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.clicks}</TableCell>
                  <TableCell className="max-w-xs truncate text-xs text-muted-foreground">{r.error ?? ""}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardTable>

        <CardTable
          title="Existing free accounts"
          description="Accounts that signed up before this feature have no sequence. This starts the tips for free accounts that have none: day 1 is sent now, and one more each day for 6 days. No welcome email. Safe to run again; accounts that already have a sequence are not changed."
        >
          <form action={enrollExistingFreeUsersAction} className="p-4">
            <Button type="submit" variant="secondary">
              Start tips for existing free accounts
            </Button>
          </form>
        </CardTable>
      </div>
    </AppShell>
  );
}
