import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { getDb } from "@/db";
import { SITES_PAGE_SIZE, adminSitesPage, type SiteSort } from "@/lib/admin-data";
import { PLATFORM_LABEL, isPlatform } from "@/lib/platform";
import { AppShell } from "@/components/app-shell";
import { adminNav } from "@/components/app-nav";
import { UserFooter } from "@/components/user-footer";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { CardTable, EmptyRow, PageHeader, creditsLine, day, usd } from "../admin-ui";
import { DetectButton } from "./detect-button";
import { Pager, SearchBox, SortLink } from "../list-controls";

export const metadata: Metadata = { title: "Admin: sites" };

type Search = Promise<{ q?: string; page?: string; sort?: string; dir?: string }>;

const SORTS = ["created", "site", "owner", "pages", "score", "calls", "spend", "research"] as const;

export default async function AdminSitesPage({ searchParams }: { searchParams: Search }) {
  const user = await requireAdmin();
  const { q: rawQ, page: rawPage, sort: rawSort, dir: rawDir } = await searchParams;
  const q = (rawQ ?? "").trim();
  const by = SORTS.find((k) => k === rawSort) ?? "created";
  const sort: SiteSort = { by, dir: rawDir ? (rawDir === "asc" ? "asc" : "desc") : by === "site" || by === "owner" ? "asc" : "desc" };
  const db = await getDb();
  const { rows, total, page, pageCount } = await adminSitesPage(db, { q, page: Number(rawPage) || 1, sort });
  const state = { q, sort: sort.by, dir: sort.dir };
  const head = (label: string, key: SiteSort["by"], firstDir: "asc" | "desc" = "desc") => (
    <SortLink label={label} by={key} current={sort.by} dir={sort.dir} firstDir={firstDir} state={{ q }} base="/admin/sites" />
  );

  return (
    <AppShell groups={adminNav()} title="Admin: sites" footer={<UserFooter name={user.name} email={user.email} admin />}>
      <div className="mx-auto w-full max-w-9xl">
        <PageHeader title="Sites" description="Every site on the platform. AI spend is for this month (UTC)." />
        <CardTable
          title="All sites"
          action={<SearchBox base="/admin/sites" q={q} placeholder="Search by site or owner email" sort={sort.by} dir={sort.dir} />}
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{head("Site", "site", "asc")}</TableHead>
                <TableHead>{head("Owner", "owner", "asc")}</TableHead>
                <TableHead>Platform</TableHead>
                <TableHead className="text-right">{head("Pages", "pages")}</TableHead>
                <TableHead className="text-right">{head("On-page score", "score")}</TableHead>
                <TableHead>Credits</TableHead>
                <TableHead className="text-right">{head("AI calls", "calls")}</TableHead>
                <TableHead className="text-right">{head("AI spend", "spend")}</TableHead>
                <TableHead>{head("Last research", "research")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? <EmptyRow colSpan={9} text={q ? `No sites match "${q}".` : "No sites yet."} /> : null}
              {rows.map((s) => (
                <TableRow key={s.id}>
                  <TableCell>
                    <div className="font-medium">{s.name}</div>
                    <div className="text-xs text-muted-foreground">{s.siteUrl}</div>
                  </TableCell>
                  <TableCell>{s.ownerEmail}</TableCell>
                  <TableCell>
                    {s.platform.id && isPlatform(s.platform.id) ? (
                      <div>
                        <Badge variant="secondary">{PLATFORM_LABEL[s.platform.id]}</Badge>
                        {s.platform.source === "manual" ? <div className="mt-1 text-xs text-muted-foreground">Chosen by the owner</div> : null}
                      </div>
                    ) : (
                      <div className="text-xs text-muted-foreground">Not detected</div>
                    )}
                    <div className="mt-1">
                      <DetectButton siteId={s.id} hasPlatform={Boolean(s.platform.source)} />
                    </div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {s.pages}
                    <div className="text-xs text-muted-foreground">{s.audited} audited</div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {s.avgScore == null ? "-" : `${s.avgScore}/100`}
                    <div className="text-xs text-muted-foreground">{s.reviewed} articles reviewed</div>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm font-medium tabular-nums">{creditsLine({ plan: s.ownerPlan, credits: s.ownerCredits, creditsExpireAt: s.ownerCreditsExpireAt })}</div>
                    {s.ownerPlan === "internal" ? null : <div className="text-xs tabular-nums text-muted-foreground">{s.creditsUsedThisMonth} used on this site this month</div>}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{s.aiCalls}</TableCell>
                  <TableCell className="text-right tabular-nums">{usd(s.aiSpend)}</TableCell>
                  <TableCell className="whitespace-nowrap">{day(s.lastResearchAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pager base="/admin/sites" state={state} page={page} pageCount={pageCount} pageSize={SITES_PAGE_SIZE} />
        </CardTable>
      </div>
    </AppShell>
  );
}
