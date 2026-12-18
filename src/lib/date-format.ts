// One date format for the whole product: "Nov 24, 2026". Pure code, so client and server components can both use it.
// Dates are shown in UTC, the zone the app stores them in, so a day never shifts for the viewer.

const DATE: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" };

/** A day ("2026-11-24"), a moment (ISO string or Date). Empty when there is no value. */
export function fmtDate(value: string | Date | null | undefined): string {
  if (!value) return "";
  const d = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00Z`) : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", DATE);
}
