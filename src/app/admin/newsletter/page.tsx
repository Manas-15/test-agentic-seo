import type { Metadata } from "next";
import { count, desc, isNotNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { getPosts } from "@/lib/content";
import { emailConfigured } from "@/lib/email";
import { IssueSender } from "./issue-sender";
import { AppShell } from "@/components/app-shell";
import { adminNav } from "@/components/app-nav";
import { UserFooter } from "@/components/user-footer";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CardTable, EmptyRow, PageHeader, StatCard, day } from "../admin-ui";

export const metadata: Metadata = { title: "Admin: newsletter" };

export default async function AdminNewsletterPage() {
  const user = await requireAdmin();
  const db = await getDb();
  const [total] = await db.select({ n: count() }).from(schema.newsletterSubscribers).where(isNotNull(schema.newsletterSubscribers.confirmedAt));
  const rows = await db.select().from(schema.newsletterSubscribers).orderBy(desc(schema.newsletterSubscribers.createdAt)).limit(500);
  const issues = await db.select().from(schema.newsletterIssues).orderBy(desc(schema.newsletterIssues.sentAt)).limit(20);
  const posts = getPosts().map((p) => ({ slug: p.slug, title: p.meta.title }));

  return (
    <AppShell groups={adminNav()} title="Admin: newsletter" footer={<UserFooter name={user.name} email={user.email} admin />}>
      <div className="mx-auto w-full max-w-9xl space-y-6">
        <PageHeader
          title="Newsletter"
          description="Send a blog post to confirmed subscribers. Pending and unsubscribed addresses never get an issue."
          action={{ href: "/admin/newsletter/export", label: "Download CSV" }}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <StatCard title="Confirmed subscribers" value={String(Number(total?.n ?? 0))} />
          <StatCard title="Showing" value={String(rows.length)} hint="The 500 newest. The CSV has everyone." />
        </div>
        <CardTable title="Send an issue">
          <div className="p-4">
            <IssueSender posts={posts} confirmed={Number(total?.n ?? 0)} ready={emailConfigured()} />
          </div>
        </CardTable>
        <CardTable title="Sent issues">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Post</TableHead>
                <TableHead>Sent</TableHead>
                <TableHead>Recipients</TableHead>
                <TableHead>Failed</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {issues.length === 0 ? <EmptyRow colSpan={4} text="No issues sent yet." /> : null}
              {issues.map((i) => (
                <TableRow key={i.id}>
                  <TableCell>{i.title}</TableCell>
                  <TableCell className="whitespace-nowrap">{day(i.sentAt)}</TableCell>
                  <TableCell>{i.recipients}</TableCell>
                  <TableCell>{i.failed}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardTable>
        <CardTable title="Newest first">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Email</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Signed up</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? <EmptyRow colSpan={3} text="No subscribers yet." /> : null}
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>{r.email}</TableCell>
                  <TableCell>{r.confirmedAt ? "Confirmed" : r.unsubscribedAt ? "Unsubscribed" : "Pending"}</TableCell>
                  <TableCell className="whitespace-nowrap">{day(r.createdAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardTable>
        <Button variant="ghost" size="sm" asChild>
          <a href="/admin/newsletter/export">Download all subscribers (CSV)</a>
        </Button>
      </div>
    </AppShell>
  );
}
