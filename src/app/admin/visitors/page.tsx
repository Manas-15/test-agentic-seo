import type { Metadata } from "next";
import { count, desc, ilike, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { AppShell } from "@/components/app-shell";
import { adminNav } from "@/components/app-nav";
import { UserFooter } from "@/components/user-footer";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CardTable, EmptyRow, PageHeader, day } from "../admin-ui";
import { Pager, SearchBox } from "../list-controls";

export const metadata: Metadata = { title: "Admin: visitors" };

const PAGE_SIZE = 50;
type Search = Promise<{ q?: string; page?: string }>;

// Leads from the free AI visibility checker: one row for each check that the visitor unlocked with a name and email.
export default async function AdminVisitorsPage({ searchParams }: { searchParams: Search }) {
  const user = await requireAdmin();
  const { q: rawQ, page: rawPage } = await searchParams;
  const q = (rawQ ?? "").trim();
  const page = Math.max(1, Number(rawPage) || 1);
  const db = await getDb();
  const where = q ? or(ilike(schema.visibilityReportLeads.email, `%${q}%`), ilike(schema.visibilityReportLeads.domain, `%${q}%`), ilike(schema.visibilityReportLeads.firstName, `%${q}%`)) : undefined;
  const [{ n }] = await db.select({ n: count() }).from(schema.visibilityReportLeads).where(where);
  const total = Number(n);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rows = await db
    .select()
    .from(schema.visibilityReportLeads)
    .where(where)
    .orderBy(desc(schema.visibilityReportLeads.createdAt))
    .limit(PAGE_SIZE)
    .offset((Math.min(page, pageCount) - 1) * PAGE_SIZE);

  return (
    <AppShell groups={adminNav()} title="Admin: visitors" footer={<UserFooter name={user.name} email={user.email} admin />}>
      <div className="mx-auto w-full max-w-9xl">
        <PageHeader title="Visitors" description="Visitors who ran a free AI visibility check. Each row is one check, with the name and email they gave before it ran." />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-muted-foreground">
            {total} {total === 1 ? "check" : "checks"}
            {q ? ` matching "${q}"` : ""}
          </div>
          <SearchBox base="/admin/visitors" q={q} placeholder="Search by name, email or domain" />
        </div>
        <CardTable title="">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Visitor</TableHead>
                <TableHead>Domain checked</TableHead>
                <TableHead>Checked on</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? <EmptyRow colSpan={3} text={q ? `No checks match "${q}".` : "No visitors have run a check yet."} /> : null}
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <div className="font-medium">{r.firstName}</div>
                    <div className="text-xs text-muted-foreground">{r.email}</div>
                  </TableCell>
                  <TableCell>
                    <div className="font-medium">{r.domain}</div>
                    <div className="text-xs text-muted-foreground">{r.origin}</div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{day(r.createdAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardTable>
        <Pager base="/admin/visitors" page={Math.min(page, pageCount)} pageCount={pageCount} pageSize={PAGE_SIZE} state={{ q }} />
      </div>
    </AppShell>
  );
}
