import type { Metadata } from "next";
import Link from "next/link";
import { setWaitlistStatusAction } from "@/app/admin/waitlist/actions";
import { getDb } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { WAITLIST_STATUSES, type WaitlistStatus } from "@/db/schema";
import { WAITLIST_PAGE_SIZE, adminWaitlistPage, type WaitlistSort } from "@/lib/admin-data";
import { AppShell } from "@/components/app-shell";
import { adminNav } from "@/components/app-nav";
import { UserFooter } from "@/components/user-footer";
import { ActionButton } from "@/components/forms";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CardTable, EmptyRow, PageHeader, day } from "../admin-ui";
import { Pager, SearchBox, SortLink, listHref } from "../list-controls";

export const metadata: Metadata = { title: "Admin: waitlist" };

type Search = Promise<{ status?: string; q?: string; page?: string; sort?: string; dir?: string }>;

const SORTS = ["joined", "person", "status"] as const;

export default async function AdminWaitlistPage({ searchParams }: { searchParams: Search }) {
  const user = await requireAdmin();
  const { status, q: rawQ, page: rawPage, sort: rawSort, dir: rawDir } = await searchParams;
  const filter = WAITLIST_STATUSES.includes(status as WaitlistStatus) ? (status as WaitlistStatus) : null;
  const q = (rawQ ?? "").trim();
  const by = SORTS.find((k) => k === rawSort) ?? "joined";
  const sort: WaitlistSort = { by, dir: rawDir ? (rawDir === "asc" ? "asc" : "desc") : by === "joined" ? "desc" : "asc" };
  const db = await getDb();
  const { rows, total, page, pageCount } = await adminWaitlistPage(db, { q, status: filter, page: Number(rawPage) || 1, sort });
  const state = { q, sort: sort.by, dir: sort.dir, status: filter ?? undefined };
  const tabHref = (s: string | null) => listHref("/admin/waitlist", { q, sort: sort.by, dir: sort.dir, status: s ?? undefined });
  const head = (label: string, key: WaitlistSort["by"], firstDir: "asc" | "desc" = "asc") => (
    <SortLink label={label} by={key} current={sort.by} dir={sort.dir} firstDir={firstDir} state={{ q, status: filter ?? undefined }} base="/admin/waitlist" />
  );

  return (
    <AppShell groups={adminNav()} title="Admin: waitlist" footer={<UserFooter name={user.name} email={user.email} admin />}>
      <div className="mx-auto w-full max-w-9xl">
        <PageHeader title="Waitlist" description="Approve people one at a time. An approved person gets an email with a link to create their account. Only approved emails can create an account." />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2 text-sm">
            {[null, ...WAITLIST_STATUSES].map((s) => (
              <Link key={s ?? "all"} href={tabHref(s)} className={`rounded-full border px-3 py-1 ${filter === s ? "bg-brand-600 text-white" : "bg-white"}`}>
                {s ?? "All"}
              </Link>
            ))}
          </div>
          <SearchBox base="/admin/waitlist" q={q} placeholder="Search by email, name or note" sort={sort.by} dir={sort.dir} status={filter ?? undefined} />
        </div>
        <CardTable title="">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{head("Person", "person")}</TableHead>
                <TableHead>Why they asked</TableHead>
                <TableHead>{head("Status", "status")}</TableHead>
                <TableHead>{head("Joined list", "joined", "desc")}</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? <EmptyRow colSpan={5} text={q ? `No one matches "${q}".` : "Nobody on the waitlist yet."} /> : null}
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <div className="font-medium">{r.email}</div>
                    <div className="text-xs text-muted-foreground">{r.name || "-"}</div>
                  </TableCell>
                  <TableCell className="max-w-xs whitespace-normal text-sm">{r.note || "-"}</TableCell>
                  <TableCell>
                    <Badge variant={r.status === "waiting" ? "secondary" : r.status === "rejected" ? "destructive" : "default"}>{r.status}</Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{day(r.createdAt)}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex flex-wrap justify-end gap-1">
                      {r.status !== "invited" && r.status !== "joined" ? (
                        <ActionButton size="sm" variant="primary" run={setWaitlistStatusAction.bind(null, r.id, "invited")}>
                          Approve
                        </ActionButton>
                      ) : null}
                      {r.status !== "rejected" && r.status !== "joined" ? (
                        <ActionButton size="sm" variant="danger" run={setWaitlistStatusAction.bind(null, r.id, "rejected")} confirm={`Reject ${r.email}?`}>
                          Reject
                        </ActionButton>
                      ) : null}
                      {r.status === "invited" ? (
                        <ActionButton size="sm" variant="secondary" run={setWaitlistStatusAction.bind(null, r.id, "invited")}>
                          Resend invite
                        </ActionButton>
                      ) : null}
                      {r.status === "rejected" || r.status === "invited" ? (
                        <ActionButton size="sm" variant="secondary" run={setWaitlistStatusAction.bind(null, r.id, "waiting")}>
                          Back to waiting
                        </ActionButton>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pager base="/admin/waitlist" state={state} page={page} pageCount={pageCount} pageSize={WAITLIST_PAGE_SIZE} />
        </CardTable>
      </div>
    </AppShell>
  );
}
