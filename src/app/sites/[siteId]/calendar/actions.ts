"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireSite } from "@/lib/auth";
import { assignDates, isWorkday, isoDay, parseHolidays } from "@/lib/calendar";
import { withDefaults, type SiteConfig } from "@/lib/site-config";
import type { FormState } from "@/app/actions";

const CALENDAR_DAYS = 30;

/** Plans the next 30 days: one ticket per working day, for tickets that are not on the calendar yet. */
export async function buildCalendarAction(siteId: string) {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const cfg = withDefaults(site.config);
  const holidays = cfg.calendar.holidays;
  const tickets = await db
    .select({
      id: schema.tickets.id,
      scheduledFor: schema.tickets.scheduledFor,
      priority: schema.tickets.priority,
      score: schema.tickets.score,
      type: schema.tickets.type,
      status: schema.tickets.status,
    })
    .from(schema.tickets)
    .where(and(eq(schema.tickets.siteId, site.id), inArray(schema.tickets.status, ["backlog", "todo", "writing", "qa", "rewrite", "ready"])));
  const plannable = tickets.filter((t) => t.type !== "technical");
  const start = isoDay(new Date());
  const plan = assignDates(plannable, start, CALENDAR_DAYS, holidays);
  for (const [id, date] of plan) {
    await db.update(schema.tickets).set({ scheduledFor: date }).where(eq(schema.tickets.id, id));
  }
  revalidatePath(`/sites/${siteId}/calendar`);
  if (plan.size === 0) throw new Error("Nothing new to plan. Every open ticket already has a day, or there are no open content tickets.");
}

/** Moves a ticket to another working day. If that day already has a ticket, the two swap days. */
export async function moveTicketAction(siteId: string, ticketId: string, _: FormState, fd: FormData): Promise<FormState> {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const cfg = withDefaults(site.config);
  const date = String(fd.get("date") ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { message: "Pick a date." };
  if (!isWorkday(date, cfg.calendar.holidays)) return { message: "Content goes out on working days only: Monday to Friday, not a holiday." };

  const [ticket] = await db
    .select({ id: schema.tickets.id, scheduledFor: schema.tickets.scheduledFor })
    .from(schema.tickets)
    .where(and(eq(schema.tickets.id, ticketId), eq(schema.tickets.siteId, site.id)))
    .limit(1);
  if (!ticket) return { message: "Ticket not found." };

  const [other] = await db
    .select({ id: schema.tickets.id })
    .from(schema.tickets)
    .where(and(eq(schema.tickets.siteId, site.id), eq(schema.tickets.scheduledFor, date), ne(schema.tickets.id, ticket.id)))
    .limit(1);
  if (other) {
    await db.update(schema.tickets).set({ scheduledFor: ticket.scheduledFor }).where(eq(schema.tickets.id, other.id));
  }
  await db.update(schema.tickets).set({ scheduledFor: date }).where(eq(schema.tickets.id, ticket.id));
  revalidatePath(`/sites/${siteId}/calendar`);
  return { ok: true, message: other ? "Moved. The other ticket moved to this ticket's old day." : "Moved." };
}

/** Saves the holidays (one date per line) that have no content. */
export async function saveHolidaysAction(siteId: string, _: FormState, fd: FormData): Promise<FormState> {
  const { raw: site } = await requireSite(siteId);
  const db = await getDb();
  const config = withDefaults(site.config) as SiteConfig;
  const holidays = parseHolidays(String(fd.get("holidays") ?? ""));
  await db
    .update(schema.sites)
    .set({ config: { ...config, calendar: { holidays } } })
    .where(eq(schema.sites.id, site.id));
  revalidatePath(`/sites/${siteId}/calendar`);
  return { ok: true, message: `Saved ${holidays.length} holiday${holidays.length === 1 ? "" : "s"}.` };
}
