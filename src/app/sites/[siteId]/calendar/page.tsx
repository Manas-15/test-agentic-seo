import { and, eq, inArray, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireSite } from "@/lib/auth";
import { addDays, isoDay, isWorkday, weekday } from "@/lib/calendar";
import { withDefaults } from "@/lib/site-config";
import { ActionButton, ActionForm } from "@/components/forms";
import { Card, PageHeader } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { buildCalendarAction, moveTicketAction, saveHolidaysAction } from "./actions";

export const metadata = { title: "Content calendar" };

const DAYS = 30;
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const CALENDAR_STATUSES = ["backlog", "todo", "writing", "qa", "rewrite", "ready"] as const;

export default async function CalendarPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const cfg = withDefaults(site.config);
  const holidays = cfg.calendar.holidays;
  const today = isoDay(new Date());
  const end = addDays(today, DAYS - 1);

  const tickets = await db
    .select()
    .from(schema.tickets)
    .where(and(eq(schema.tickets.siteId, site.id), inArray(schema.tickets.status, [...CALENDAR_STATUSES])));
  const byDay = new Map<string, (typeof tickets)[number]>();
  for (const t of tickets) if (t.scheduledFor) byDay.set(t.scheduledFor, t);
  const unscheduled = tickets.filter((t) => !t.scheduledFor && t.type !== "technical");

  const technicalIndexing = await db
    .select({ id: schema.indexingChecks.id })
    .from(schema.indexingChecks)
    .where(and(eq(schema.indexingChecks.siteId, site.id), eq(schema.indexingChecks.category, "technical"), isNull(schema.indexingChecks.handedOffAt)));
  const technicalTickets = await db
    .select({ id: schema.tickets.id, title: schema.tickets.title })
    .from(schema.tickets)
    .where(and(eq(schema.tickets.siteId, site.id), eq(schema.tickets.type, "technical"), inArray(schema.tickets.status, [...CALENDAR_STATUSES])));

  // Lay the 30 days out as weeks, Monday first. Blank cells line up the first week.
  const first = weekday(today);
  const lead = first === 0 ? 6 : first - 1;
  const cells: (string | null)[] = [...Array(lead).fill(null)];
  for (let i = 0; i < DAYS; i++) cells.push(addDays(today, i));
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  const scheduledCount = [...byDay.keys()].filter((d) => d >= today && d <= end).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Content calendar"
        subtitle={`${today} to ${end}. One article a working day (Monday to Friday). Weekends and holidays have no content. Move any item to another working day.`}
        actions={<ActionButton variant="primary" run={buildCalendarAction.bind(null, site.id)}>Plan the next 30 days</ActionButton>}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <div className="text-xs text-gray-500">Scheduled in the next 30 days</div>
          <div className="text-2xl font-semibold tabular-nums">{scheduledCount}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-gray-500">Open content tickets, no day yet</div>
          <div className="text-2xl font-semibold tabular-nums">{unscheduled.length}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-gray-500">Technical items for developers</div>
          <div className="text-2xl font-semibold tabular-nums">{technicalIndexing.length + technicalTickets.length}</div>
          <a href={`/sites/${site.id}/indexing`} className="text-xs text-brand-700 underline">
            See indexing problems
          </a>
        </Card>
      </div>

      <div className="overflow-x-auto rounded-lg border bg-white">
        <div className="grid min-w-[700px] grid-cols-7 border-b bg-gray-50 text-xs font-medium text-gray-600">
          {WEEK.map((w) => (
            <div key={w} className="px-2 py-2">
              {w}
            </div>
          ))}
        </div>
        {weeks.map((week, wi) => (
          <div key={wi} className="grid min-w-[700px] grid-cols-7 border-b last:border-b-0">
            {week.map((day, di) => {
              if (!day) return <div key={di} className="min-h-28 border-r bg-gray-50/60 last:border-r-0" />;
              const ticket = byDay.get(day);
              const working = isWorkday(day, holidays);
              const isHoliday = holidays.includes(day);
              const dayNum = day.slice(8);
              return (
                <div key={di} className={`min-h-28 space-y-2 border-r p-2 last:border-r-0 ${working ? "" : "bg-gray-50"}`}>
                  <div className="flex items-center justify-between text-xs">
                    <span className={`font-semibold ${day === today ? "text-brand-700" : "text-gray-700"}`}>
                      {Number(dayNum)}
                      {day === today ? " · today" : ""}
                    </span>
                    {isHoliday ? <Badge variant="outline">Holiday</Badge> : null}
                  </div>
                  {!working ? (
                    <p className="text-xs text-gray-400">No content</p>
                  ) : ticket ? (
                    <div className="space-y-1 rounded-md border border-brand-200 bg-brand-50/60 p-2 text-xs">
                      <a href={`/sites/${site.id}/board`} className="font-medium text-gray-900 hover:underline">
                        {ticket.title}
                      </a>
                      <div className="text-gray-600">Fixes: {ticket.keyword}</div>
                      <div className="text-gray-500">{ticket.status}</div>
                      <ActionForm action={moveTicketAction.bind(null, site.id, ticket.id)} submitLabel="Move">
                        <input type="date" name="date" min={today} max={end} className="mt-1 w-full rounded border px-1 py-0.5 text-xs" required />
                      </ActionForm>
                    </div>
                  ) : (
                    <p className="text-xs text-gray-400">Open slot</p>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {unscheduled.length > 0 ? (
        <Card className="space-y-2 p-4">
          <h2 className="text-sm font-semibold">Waiting for a day</h2>
          <p className="text-xs text-gray-600">Press &quot;Plan the next 30 days&quot; to give these a working day.</p>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {unscheduled.slice(0, 20).map((t) => (
              <li key={t.id}>
                {t.title} <span className="text-gray-500">({t.keyword})</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card className="space-y-2 p-4">
        <h2 className="text-sm font-semibold">Technical items (for developers)</h2>
        {technicalTickets.length === 0 && technicalIndexing.length === 0 ? (
          <p className="text-sm text-gray-500">Nothing technical is waiting.</p>
        ) : (
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {technicalTickets.map((t) => (
              <li key={t.id}>{t.title}</li>
            ))}
            {technicalIndexing.length > 0 ? <li>{technicalIndexing.length} page{technicalIndexing.length === 1 ? "" : "s"} with indexing problems. Send them from the Indexing page.</li> : null}
          </ul>
        )}
      </Card>

      <Card className="space-y-3 p-4">
        <h2 className="text-sm font-semibold">Holidays with no content</h2>
        <p className="text-xs text-gray-600">One date per line, for example 2026-12-25. Weekends are always skipped.</p>
        <ActionForm action={saveHolidaysAction.bind(null, site.id)} submitLabel="Save holidays">
          <textarea name="holidays" rows={4} defaultValue={holidays.join("\n")} className="w-full rounded-md border border-gray-300 px-3 py-2 font-mono text-xs" />
        </ActionForm>
      </Card>
    </div>
  );
}
