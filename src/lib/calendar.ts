// Content calendar rules: one item per working day (Monday to Friday, not a holiday).
// Dates are YYYY-MM-DD and use UTC, so every server and browser agrees on the day. Pure functions, client-safe.

export function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return isoDay(d);
}

export function weekday(iso: string): number {
  return new Date(`${iso}T00:00:00Z`).getUTCDay(); // 0 = Sunday, 6 = Saturday
}

export function isWorkday(iso: string, holidays: readonly string[]): boolean {
  const w = weekday(iso);
  return w >= 1 && w <= 5 && !holidays.includes(iso);
}

/** Every working day from `start` (inclusive) for `days` calendar days. */
export function workdays(start: string, days: number, holidays: readonly string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < days; i++) {
    const day = addDays(start, i);
    if (isWorkday(day, holidays)) out.push(day);
  }
  return out;
}

export type Schedulable = { id: string; scheduledFor: string | null; priority: number; score: number | null };

/**
 * Gives every unscheduled ticket the next free working day, best tickets first
 * (lowest priority number, then highest score). Tickets that already have a date keep it.
 * Returns the new date for each ticket that was given one.
 */
export function assignDates(tickets: Schedulable[], start: string, days: number, holidays: readonly string[]): Map<string, string> {
  const taken = new Set(tickets.map((t) => t.scheduledFor).filter((d): d is string => !!d));
  const free = workdays(start, days, holidays).filter((d) => !taken.has(d));
  const queue = tickets
    .filter((t) => !t.scheduledFor)
    .sort((a, b) => a.priority - b.priority || (b.score ?? 0) - (a.score ?? 0));
  const out = new Map<string, string>();
  queue.forEach((t, i) => {
    if (i < free.length) out.set(t.id, free[i]);
  });
  return out;
}

/** Parses the holiday box: one date per line, YYYY-MM-DD. Invalid lines are dropped. */
export function parseHolidays(text: string): string[] {
  const dates = text
    .split(/[\r\n,]+/)
    .map((l) => l.trim())
    .filter((l) => /^\d{4}-\d{2}-\d{2}$/.test(l) && !Number.isNaN(new Date(`${l}T00:00:00Z`).getTime()));
  return [...new Set(dates)].sort();
}
