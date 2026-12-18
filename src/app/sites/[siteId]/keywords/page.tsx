import { desc, eq, and } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireSite } from "@/lib/auth";
import { runJobAction } from "@/app/actions";
import { ActionButton } from "@/components/forms";
import { createOpportunityTicketAction } from "./actions";
import { SubmitButton } from "@/components/forms";
import { Badge } from "@/components/ui/badge";
import { Card, StatusBadge, TYPE_LABEL, Empty } from "@/components/ui";
import { latestResearchRuns, researchStatus } from "@/lib/research-status";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmtDate } from "@/lib/date-format";
import Link from "next/link";

export const metadata = { title: "Keywords" };

type Opp = {
  keyword?: string;
  title?: string;
  type?: string;
  intent?: string;
  priority?: number;
  total?: number;
  secondaryKeywords?: string[];
  reason?: string;
  targetUrl?: string | null;
};
type Rejected = { keyword?: string; reason?: string };

const PRIORITY: Record<number, { label: string; className: string }> = {
  1: { label: "High", className: "bg-red-50 text-red-700" },
  2: { label: "Medium", className: "bg-amber-50 text-amber-700" },
  3: { label: "Low", className: "bg-gray-100 text-gray-600" },
};
const norm = (k: string) => k.trim().toLowerCase().replace(/\s+/g, " ");

/** Keywords: everything keyword research found, newest first, with what became of each one. */
export default async function Keywords({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await requireSite(siteId);
  const db = await getDb();

  const reports = await db
    .select()
    .from(schema.reports)
    .where(and(eq(schema.reports.siteId, site.id), eq(schema.reports.kind, "research")))
    .orderBy(desc(schema.reports.createdAt))
    .limit(30);
  const tickets = await db
    .select({ id: schema.tickets.id, number: schema.tickets.number, keyword: schema.tickets.keyword, status: schema.tickets.status })
    .from(schema.tickets)
    .where(eq(schema.tickets.siteId, site.id));
  const ticketByKeyword = new Map(tickets.map((t) => [norm(t.keyword), t]));
  const ticketByNumber = new Map(tickets.map((t) => [t.number, t]));

  // Newest research wins when a keyword was found more than once.
  const found = new Map<string, { opp: Opp; at: Date; times: number }>();
  const rejected = new Map<string, { r: Rejected; at: Date }>();
  for (const rep of reports) {
    const data = rep.data as { opportunities?: Opp[]; doNotPursue?: Rejected[] };
    for (const o of data.opportunities ?? []) {
      if (!o.keyword) continue;
      const k = norm(o.keyword);
      const prev = found.get(k);
      found.set(k, prev ? { ...prev, times: prev.times + 1 } : { opp: o, at: new Date(rep.createdAt), times: 1 });
    }
    for (const r of data.doNotPursue ?? []) {
      if (r.keyword && !rejected.has(norm(r.keyword))) rejected.set(norm(r.keyword), { r, at: new Date(rep.createdAt) });
    }
  }
  const research = researchStatus(site.lastResearchAt, (await latestResearchRuns(db, [site.id])).get(site.id));
  const rows = [...found.entries()].sort((a, b) => +b[1].at - +a[1].at || (a[1].opp.priority ?? 9) - (b[1].opp.priority ?? 9) || (b[1].opp.total ?? 0) - (a[1].opp.total ?? 0));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Keywords</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Keywords found by keyword research. The strongest ones become articles on the Content board.
          </p>
          <p className={`mt-1 max-w-2xl text-sm ${research.failed ? "text-red-600" : "text-muted-foreground"}`}>Keyword research {research.text}.</p>
        </div>
        <form action={runJobAction.bind(null, site.id, "research")}>
          <SubmitButton variant="secondary">Run keyword research</SubmitButton>
        </form>
      </div>

      <Card>
        {rows.length === 0 ? (
          <Empty>No keywords yet. Run keyword research, or wait for the weekly run.</Empty>
        ) : (
          <div className="-m-4 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-4 py-3">Date</TableHead>
                  <TableHead className="w-full py-3">Keyword</TableHead>
                  <TableHead className="px-4 py-3">Type</TableHead>
                  <TableHead className="px-4 py-3">Priority</TableHead>
                  <TableHead className="px-4 py-3">Article</TableHead>
                  <TableHead className="px-4 py-3">Score</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map(([k, { opp, at }]) => {
                  const t = ticketByKeyword.get(k);
                  const pr = PRIORITY[opp.priority ?? 0];
                  return (
                    <TableRow key={k} className="align-top">
                      <TableCell className="px-4 py-3 text-xs whitespace-nowrap text-gray-500">{fmtDate(at)}</TableCell>
                      <TableCell className="py-3 whitespace-normal">
                        <div className="font-medium text-gray-900">{opp.keyword}</div>
                        {opp.title && <div className="mt-0.5 text-xs text-gray-600">{opp.title}</div>}
                        {opp.reason && <p className="mt-1 line-clamp-2 text-xs text-gray-500" title={opp.reason}>{opp.reason}</p>}
                      </TableCell>
                      <TableCell className="px-4 py-3 whitespace-nowrap">{opp.type ? <Badge variant="secondary">{TYPE_LABEL[opp.type] ?? opp.type.replace(/_/g, " ")}</Badge> : "–"}</TableCell>
                      <TableCell className="px-4 py-3">{pr ? <Badge className={pr.className}>{pr.label}</Badge> : "–"}</TableCell>
                      <TableCell className="px-4 py-3 whitespace-nowrap">
                        {t ? (
                          <a className="inline-flex items-center gap-2 hover:underline" href={`/sites/${site.id}/tickets/${t.id}`}>
                            <span className="font-medium text-gray-700">#{t.number}</span>
                            <StatusBadge status={t.status} />
                          </a>
                        ) : (
                          <ActionButton run={createOpportunityTicketAction.bind(null, site.id, { ...opp, keyword: opp.keyword ?? "" })}>Create ticket</ActionButton>
                        )}
                      </TableCell>
                      <TableCell className="px-4 py-3 tabular-nums">{opp.total ?? "–"}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      {rejected.size > 0 && (
        <Card title={`Skipped keywords (${rejected.size})`}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pb-2">Keyword</TableHead>
                <TableHead className="pb-2">Why it was skipped</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[...rejected.values()].map(({ r }) => (
                <TableRow key={r.keyword}>
                  <TableCell className="py-1.5 pr-3 font-medium whitespace-normal">{r.keyword}</TableCell>
                  <TableCell className="py-1.5 text-gray-600 whitespace-normal">{linkTicketNumbers(r.reason ?? "", site.id, ticketByNumber)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}

/** Turns "ticket #12", "ticket 12" and "ticket no. 12" into links to that ticket. Numbers with no ticket stay plain text. */
function linkTicketNumbers(text: string, siteId: string, byNumber: Map<number, { id: string }>) {
  // "#12", "ticket 12", "ticket #12" and "ticket no. 12" all name a ticket number.
  // The "ticket" word is part of the link, so the whole phrase is clickable.
  return text.split(/(#\d+|\btickets? (?:(?:no\.?|#) ?)?\d+)/gi).map((part, i) => {
    const m = part.match(/(\d+)$/);
    const t = m && /^(#|tickets? )/i.test(part) ? byNumber.get(Number(m[1])) : undefined;
    return t ? (
      <Link key={i} href={`/sites/${siteId}/tickets/${t.id}`} className="text-brand-700 underline">
        {part}
      </Link>
    ) : (
      <span key={i}>{part}</span>
    );
  });
}
