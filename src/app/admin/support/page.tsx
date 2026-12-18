import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { SUPPORT_KINDS, SUPPORT_STATUSES, type SupportKind, type SupportStatus } from "@/db/schema";
import { SUPPORT_KIND_LABEL } from "@/lib/support-kinds";
import { AppShell } from "@/components/app-shell";
import { adminNav } from "@/components/app-nav";
import { UserFooter } from "@/components/user-footer";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CardTable, EmptyRow, PageHeader, day } from "../admin-ui";
import { SupportFilters } from "./filter-selects";
import { SupportSearch } from "./support-search";

export const metadata: Metadata = { title: "Admin: support" };

export default async function AdminSupportPage({ searchParams }: { searchParams: Promise<{ status?: string; kind?: string; q?: string }> }) {
  const user = await requireAdmin();
  const { status, kind, q: rawQ } = await searchParams;
  const q = (rawQ ?? "").trim();
  const kindFilter = SUPPORT_KINDS.includes(kind as SupportKind) ? (kind as SupportKind) : null;
  const filter = SUPPORT_STATUSES.includes(status as SupportStatus) ? (status as SupportStatus) : null;
  const db = await getDb();
  const query = db.select().from(schema.supportTickets);
  const pattern = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const search = q
    ? or(
        ilike(schema.supportTickets.ref, pattern),
        ilike(schema.supportTickets.subject, pattern),
        ilike(schema.supportTickets.name, pattern),
        ilike(schema.supportTickets.email, pattern),
      )
    : undefined;
  const conditions = [filter ? eq(schema.supportTickets.status, filter) : undefined, kindFilter ? eq(schema.supportTickets.kind, kindFilter) : undefined, search].filter((c) => c !== undefined);
  const rows = await (conditions.length ? query.where(and(...conditions)) : query).orderBy(desc(schema.supportTickets.updatedAt)).limit(200);

  return (
    <AppShell groups={adminNav()} title="Admin: support" footer={<UserFooter name={user.name} email={user.email} admin />}>
      <div className="mx-auto w-full max-w-9xl">
        <PageHeader title="Support tickets" description="Newest activity first. Open a ticket to reply." />
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm tabular-nums text-muted-foreground">{rows.length} {rows.length === 1 ? "ticket" : "tickets"}</span>
          <div className="flex flex-wrap items-center gap-3">
            <SupportSearch q={q} status={filter} kind={kindFilter} />
            <SupportFilters
              q={q}
              status={filter}
              kind={kindFilter}
              statuses={SUPPORT_STATUSES}
              kinds={SUPPORT_KINDS}
              kindLabel={SUPPORT_KIND_LABEL}
            />
          </div>
        </div>
        <CardTable>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ref</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Subject</TableHead>
                <TableHead>From</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Updated</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? <EmptyRow colSpan={6} text="No messages yet." /> : null}
              {rows.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="font-mono">
                    <Link className="text-brand-700 underline" href={`/admin/support/${t.id}`}>
                      {t.ref}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{SUPPORT_KIND_LABEL[t.kind]}</Badge>
                  </TableCell>
                  <TableCell>{t.subject}</TableCell>
                  <TableCell>
                    {t.name} <span className="text-xs text-muted-foreground">{t.email}</span>
                  </TableCell>
                  <TableCell>
                    <Badge variant={t.status === "open" ? "destructive" : "secondary"}>{t.status}</Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{day(t.updatedAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardTable>
      </div>
    </AppShell>
  );
}
