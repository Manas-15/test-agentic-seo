import { googleCredential } from "@/lib/integrations/google-credential";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import Link from "next/link";
import { getDb } from "@/db";
import { requireSite } from "@/lib/auth";
import { decryptSecrets } from "@/lib/crypto";
import { withDefaults } from "@/lib/site-config";
import { runJobAction } from "@/app/actions";
import { createRefreshTicketAction } from "./actions";
import { OPEN_STATUSES } from "@/lib/agents/context";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { schema } from "@/db";
import { ActionButton, SubmitButton } from "@/components/forms";
import { PerfChart, Sparkline } from "@/components/perf-chart";
import { Card, cx, Empty, PageHeader, timeAgo } from "@/components/ui";
import {
  addDays,
  latestGscDay,
  pageMoves,
  pageSparks,
  periods,
  siteSeries,
  splitMovers,
  sumPeriod,
  type Compare,
  type Metric,
  type PageMove,
  type Period,
} from "@/lib/performance";
import { fmtDate } from "@/lib/date-format";

type Search = { range?: string; compare?: string; metric?: string };

const fmtDay = (d: string) => fmtDate(d);
const trimSlash = (url: string) => url.replace(/\/+$/, "");
const pathOf = (url: string) => {
  try {
    const u = new URL(url);
    return u.pathname + u.search || "/";
  } catch {
    return url;
  }
};

export default async function Performance({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Promise<Search> }) {
  const { siteId } = await params;
  const sp = await searchParams;
  const range = sp.range === "90" ? 90 : 28;
  const compare: Compare = sp.compare === "day" ? "day" : "week";
  const metric: Metric = sp.metric === "clicks" ? "clicks" : "impressions";
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const cfg = withDefaults(site.config);
  const connected = Boolean(googleCredential(decryptSecrets(site.secrets)) && cfg.gsc.property);
  const lastDay = await latestGscDay(db, site.id);
  const href = (p: Partial<Search>) => {
    const q = new URLSearchParams({ range: String(range), compare, metric, ...p });
    return `/sites/${site.id}/performance?${q}`;
  };

  const header = (
    <PageHeader
      title="Google search results"
      subtitle={
        <>
          Google Search Console clicks and impressions, pulled every day.
          {site.lastGscDailyAt && <> Last pull {timeAgo(site.lastGscDailyAt)}.</>}
          {lastDay && <> Newest full day: {fmtDay(lastDay)} (Google needs about 2 days to finish a day).</>}
        </>
      }
      actions={
        connected && (
          <form action={runJobAction.bind(null, site.id, "gsc_daily")}>
            <SubmitButton variant="secondary">Pull now</SubmitButton>
          </form>
        )
      }
    />
  );

  if (!connected || !lastDay)
    return (
      <div className="space-y-6">
        {header}
        <Card>
          <Empty>
            {connected ? (
              <>No daily numbers yet. The first pull reads the last 90 days. Click Pull now, or wait for the daily pull.</>
            ) : (
              <>
                Connect Search Console in{" "}
                <Link className="text-brand-700 underline" href={`/sites/${site.id}/settings/integrations`}>
                  Settings &gt; Search Console
                </Link>
                . Then this page fills in every day.
              </>
            )}
          </Empty>
        </Card>
      </div>
    );

  const series = await siteSeries(db, site.id, lastDay, Math.max(range, 14));
  const shown = series.slice(-range);
  const day = { cur: sumPeriod(series.slice(-1)), prev: sumPeriod(series.slice(-2, -1)) };
  const week = { cur: sumPeriod(series.slice(-7)), prev: sumPeriod(series.slice(-14, -7)) };

  const moves = await pageMoves(db, site.id, lastDay, compare, metric);
  const { up, down, upCount, downCount, flat } = splitMovers(moves);
  const openRows = await db
    .select({ id: schema.tickets.id, number: schema.tickets.number, targetUrl: schema.tickets.targetUrl })
    .from(schema.tickets)
    .where(and(eq(schema.tickets.siteId, site.id), inArray(schema.tickets.status, [...OPEN_STATUSES]), isNotNull(schema.tickets.targetUrl)));
  const openTickets = new Map(openRows.map((t) => [t.targetUrl!.replace(/\/+$/, ""), t]));
  // When each page went live: the day a ticket was published, else the sitemap's lastmod (the last change Google was told about).
  const livePages = await db.select({ url: schema.pages.url, lastmod: schema.pages.lastmod }).from(schema.pages).where(eq(schema.pages.siteId, site.id));
  const publishedTickets = await db
    .select({ url: schema.tickets.publishedUrl, at: schema.tickets.completedAt })
    .from(schema.tickets)
    .where(and(eq(schema.tickets.siteId, site.id), eq(schema.tickets.status, "published"), isNotNull(schema.tickets.publishedUrl)));
  const liveDates = new Map<string, string>();
  for (const p of livePages) if (p.lastmod) liveDates.set(trimSlash(p.url), `Updated ${fmtDate(p.lastmod.slice(0, 10))}`);
  for (const t of publishedTickets) if (t.url && t.at) liveDates.set(trimSlash(t.url), `Published ${fmtDate(t.at)}`);
  const sparks = await pageSparks(db, site.id, [...up, ...down].map((m) => m.page), lastDay, 14, metric);
  const { cur, prev } = periods(lastDay, compare);
  const curLabel = compare === "day" ? fmtDay(cur.end) : `${fmtDay(cur.start)} - ${fmtDay(cur.end)}`;
  const prevLabel = compare === "day" ? fmtDay(prev.end) : `${fmtDay(prev.start)} - ${fmtDay(prev.end)}`;

  return (
    <div className="space-y-6">
      {header}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Clicks" day={day} week={week} value={(p) => p.clicks} fmt={(v) => v.toLocaleString()} lastDay={lastDay} />
        <Tile label="Impressions" day={day} week={week} value={(p) => p.impressions} fmt={(v) => v.toLocaleString()} lastDay={lastDay} />
        <Tile label="CTR" day={day} week={week} value={(p) => p.ctr * 100} fmt={(v) => `${v.toFixed(1)}%`} points lastDay={lastDay} />
        <Tile label="Avg position" day={day} week={week} value={(p) => p.position} fmt={(v) => v.toFixed(1)} lowerIsBetter lastDay={lastDay} />
      </div>

      <Card
        title={`Daily trend, last ${range} days`}
        actions={
          <Segmented
            items={[
              { label: "28 days", href: href({ range: "28" }), active: range === 28 },
              { label: "90 days", href: href({ range: "90" }), active: range === 90 },
            ]}
          />
        }
      >
        <PerfChart points={shown} />
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-xs text-brand-700">Show as table</summary>
          <div className="mt-2 max-h-80 overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pb-1">Day</TableHead>
                  <TableHead className="pb-1 text-right">Clicks</TableHead>
                  <TableHead className="pb-1 text-right">Impressions</TableHead>
                  <TableHead className="pb-1 text-right">CTR</TableHead>
                  <TableHead className="pb-1 text-right">Avg position</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...shown].reverse().map((p) => (
                  <TableRow key={p.date} className="border-t border-gray-100">
                    <TableCell className="py-1">{fmtDay(p.date)}</TableCell>
                    <TableCell className="py-1 text-right">{p.clicks.toLocaleString()}</TableCell>
                    <TableCell className="py-1 text-right">{p.impressions.toLocaleString()}</TableCell>
                    <TableCell className="py-1 text-right">{(p.ctr * 100).toFixed(1)}%</TableCell>
                    <TableCell className="py-1 text-right">{p.position ? p.position.toFixed(1) : "-"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </details>
      </Card>

      <Card
        title="Pages going up and down"
        actions={
          <div className="flex flex-wrap gap-2">
            <Segmented
              items={[
                { label: "Day over day", href: href({ compare: "day" }), active: compare === "day" },
                { label: "Week over week", href: href({ compare: "week" }), active: compare === "week" },
              ]}
            />
            <Segmented
              items={[
                { label: "Clicks", href: href({ metric: "clicks" }), active: metric === "clicks" },
                { label: "Impressions", href: href({ metric: "impressions" }), active: metric === "impressions" },
              ]}
            />
          </div>
        }
      >
        <p className="mb-4 text-sm text-gray-600">
          {metric === "clicks" ? "Clicks" : "Impressions"} on <b>{curLabel}</b> compared with <b>{prevLabel}</b>: <span className="font-medium text-gray-900">▲ {upCount} pages up</span>,{" "}
          <span className="font-medium text-gray-900">▼ {downCount} down</span>, {flat} with no change.
          {compare === "day" && " One day moves a lot on small numbers. Use week over week to see the real trend."}
        </p>
        <div className="grid gap-6 xl:grid-cols-2">
          <MoverTable title="Going up" dir="up" moves={up} total={upCount} metric={metric} sparks={sparks} compare={compare} siteId={site.id} openTickets={openTickets} liveDates={liveDates} />
          <MoverTable title="Going down" dir="down" moves={down} total={downCount} metric={metric} sparks={sparks} compare={compare} siteId={site.id} openTickets={openTickets} liveDates={liveDates} />
        </div>
      </Card>
    </div>
  );
}

function Segmented({ items }: { items: { label: string; href: string; active: boolean }[] }) {
  return (
    <div className="inline-flex rounded-md border border-gray-300 bg-white p-0.5 text-xs">
      {items.map((i) => (
        <Link
          key={i.label}
          href={i.href}
          scroll={false}
          className={cx("rounded px-2.5 py-1", i.active ? "bg-gray-900 font-medium text-white" : "text-gray-700 hover:bg-gray-100")}
        >
          {i.label}
        </Link>
      ))}
    </div>
  );
}

/** ▲/▼ plus the change. The arrow says the direction; good or bad is the color, never alone. */
function Change({ delta, base, fmt, lowerIsBetter, points }: { delta: number | null; base: number | null; fmt: (v: number) => string; lowerIsBetter?: boolean; points?: boolean }) {
  if (delta === null || Math.abs(delta) < 1e-9) return <span className="text-gray-500">no change</span>;
  const good = lowerIsBetter ? delta < 0 : delta > 0;
  const pct = !points && base ? ` (${delta > 0 ? "+" : ""}${Math.round((delta / base) * 100)}%)` : "";
  return (
    <span className="whitespace-nowrap">
      <span className={good ? "text-green-700" : "text-red-700"} aria-label={good ? "better" : "worse"}>
        {delta > 0 ? "▲" : "▼"}
      </span>{" "}
      <span className="text-gray-900">
        {delta > 0 ? "+" : "-"}
        {points ? `${Math.abs(delta).toFixed(1)} pts` : fmt(Math.abs(delta))}
      </span>
      <span className="text-gray-500">{pct}</span>
    </span>
  );
}

function Tile({
  label,
  day,
  week,
  value,
  fmt,
  lowerIsBetter,
  points,
  lastDay,
}: {
  label: string;
  day: { cur: Period; prev: Period };
  week: { cur: Period; prev: Period };
  value: (p: Period) => number | null;
  fmt: (v: number) => string;
  lowerIsBetter?: boolean;
  points?: boolean;
  lastDay: string;
}) {
  const diff = (a: number | null, b: number | null) => (a === null || b === null ? null : a - b);
  const w = value(week.cur);
  const d = value(day.cur);
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="text-xs font-medium text-gray-500">{label}, last 7 days</div>
      <div className="mt-1 text-2xl font-semibold text-gray-900">{w === null ? "-" : fmt(w)}</div>
      <div className="text-xs">
        <Change delta={diff(w, value(week.prev))} base={value(week.prev)} fmt={fmt} lowerIsBetter={lowerIsBetter} points={points} />{" "}
        <span className="text-gray-500">vs the 7 days before</span>
      </div>
      <div className="mt-2 border-t border-gray-100 pt-2 text-xs text-gray-500">
        {fmtDay(lastDay)}: <span className="font-medium text-gray-900">{d === null ? "-" : fmt(d)}</span>{" "}
        <Change delta={diff(d, value(day.prev))} base={value(day.prev)} fmt={fmt} lowerIsBetter={lowerIsBetter} points={points} /> vs {fmtDay(addDays(lastDay, -1))}
      </div>
    </div>
  );
}

function MoverTable({
  title,
  dir,
  moves,
  total,
  metric,
  sparks,
  compare,
  siteId,
  openTickets,
  liveDates,
}: {
  title: string;
  dir: "up" | "down";
  moves: PageMove[];
  total: number;
  metric: Metric;
  sparks: Map<string, number[]>;
  compare: Compare;
  siteId: string;
  openTickets: Map<string, { id: string; number: number }>;
  liveDates: Map<string, string>;
}) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold">
        {dir === "up" ? "▲" : "▼"} {title} <span className="font-normal text-gray-500">({total})</span>
      </h3>
      {moves.length === 0 ? (
        <Empty>No page went {dir}.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pb-2">Page</TableHead>
                <TableHead className="pb-2 text-right">Before</TableHead>
                <TableHead className="pb-2 text-right">Now</TableHead>
                <TableHead className="pb-2 text-right">Change</TableHead>
                <TableHead className="pb-2 text-right" title="Average position in Google. Lower is better.">
                  Position
                </TableHead>
                <TableHead className="pb-2 pl-3">14 days</TableHead>
                <TableHead className="pb-2 pl-3 text-center" title="Adds this page to the ticket board to be rewritten">
                  Ticket
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {moves.map((m) => (
                <TableRow key={m.page} className="border-t border-gray-100">
                  <TableCell className="max-w-[16rem] truncate py-1.5 pr-2" title={m.page}>
                    <a href={m.page} target="_blank" rel="noreferrer" className="hover:underline">
                      {pathOf(m.page)}
                    </a>
                    {liveDates.get(trimSlash(m.page)) && <div className="text-[11px] text-gray-500">{liveDates.get(trimSlash(m.page))}</div>}
                    {m.prev[metric] === 0 && <span className="ml-1 rounded bg-gray-100 px-1 text-[10px] text-gray-600">new</span>}
                    {m.cur[metric] === 0 && <span className="ml-1 rounded bg-gray-100 px-1 text-[10px] text-gray-600">none now</span>}
                  </TableCell>
                  <TableCell className="py-1.5 text-right text-gray-600">{m.prev[metric].toLocaleString()}</TableCell>
                  <TableCell className="py-1.5 text-right">{m.cur[metric].toLocaleString()}</TableCell>
                  <TableCell className="py-1.5 text-right">
                    <Change delta={m.delta} base={m.prev[metric]} fmt={(v) => v.toLocaleString()} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap py-1.5 text-right text-xs text-gray-600">
                    {m.prev.position ? m.prev.position.toFixed(1) : "-"} → {m.cur.position ? m.cur.position.toFixed(1) : "-"}
                  </TableCell>
                  <TableCell className="py-1.5 pl-3">
                    <Sparkline values={sparks.get(m.page) ?? []} title={`${metric}, last 14 days: ${(sparks.get(m.page) ?? []).join(", ")}`} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap py-1.5 pl-3 text-center">
                      {openTickets.has(m.page.replace(/\/+$/, "")) ? (
                        <Link className="text-brand-700 underline" href={`/sites/${siteId}/tickets/${openTickets.get(m.page.replace(/\/+$/, ""))!.id}`}>
                          Open ticket #{openTickets.get(m.page.replace(/\/+$/, ""))!.number}
                        </Link>
                      ) : (
                        <ActionButton
                          variant="ghost"
                          run={createRefreshTicketAction.bind(
                            null,
                            siteId,
                            m.page,
                            `${metric} went from ${m.prev[metric].toLocaleString()} to ${m.cur[metric].toLocaleString()} (${compare === "day" ? "day over day" : "week over week"}).`,
                          )}
                        >
                          Create ticket
                        </ActionButton>
                      )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
