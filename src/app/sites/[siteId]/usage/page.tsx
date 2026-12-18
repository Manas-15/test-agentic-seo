import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getDb } from "@/db";
import { requireSite } from "@/lib/auth";
import { daysAgo } from "@/lib/time";
import { creditHistory } from "@/lib/usage-queries";
import { Card, cx, Empty, PageHeader } from "@/components/ui";
import Link from "next/link";
import { LocalTime } from "@/components/local-time";

const RANGES = [7, 30, 90];

export default async function Usage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Promise<{ days?: string }> }) {
  const { siteId } = await params;
  const { days: d } = await searchParams;
  const days = RANGES.includes(Number(d)) ? Number(d) : 30;
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const since = daysAgo(days);
  const ranges = (
    <div className="flex gap-1">
      {RANGES.map((r) => (
        <Link
          key={r}
          href={`?days=${r}`}
          className={cx("rounded-md border px-2.5 py-1 text-sm", r === days ? "border-brand-500 bg-brand-50 text-brand-800" : "border-gray-200 bg-white hover:bg-gray-50")}
        >
          {r} days
        </Link>
      ))}
    </div>
  );
  // Customers pay in credits, so they see credits, whatever roles the account has. Tokens, models and searches are only in the admin area (/admin/usage).
  const history = await creditHistory(db, site.id, since);
  const used = history.reduce((n, r) => n - r.delta, 0);
  return (
    <div className="space-y-6">
      <PageHeader title="Credits used" subtitle="What this site spent its credits on." actions={ranges} />
      <Card title={`Last ${days} days`}>
        <div className="text-2xl font-semibold tabular-nums">{used}</div>
        <div className="text-xs text-gray-600">credit{used === 1 ? "" : "s"} used</div>
      </Card>
      <Card title="Details">
        {history.length === 0 ? (
          <Empty>No credits used in this period.</Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pb-2">When</TableHead>
                <TableHead className="pb-2">What</TableHead>
                <TableHead className="pb-2 text-right">Credits</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {history.map((r) => (
                <TableRow key={r.id} className="border-t border-gray-100">
                  <TableCell className="py-1.5 tabular-nums"><LocalTime iso={r.createdAt.toISOString()} mode="datetime" /></TableCell>
                  <TableCell className="py-1.5">{r.note || (r.kind === "refund" ? "Refund" : "Credits used")}</TableCell>
                  <TableCell className="py-1.5 text-right tabular-nums">{r.delta > 0 ? `+${r.delta}` : r.delta}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
