"use client";

import { useSyncExternalStore } from "react";

/** Times are stored in UTC. These show them in the viewer's own time zone, so one screen never mixes zones. */

const noop = () => () => {};
/** False while rendering on the server and during hydration, true afterwards in the browser. */
function useMounted() {
  return useSyncExternalStore(noop, () => true, () => false);
}

const TIME: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit", second: "2-digit" };

/** One moment in the viewer's time zone. The first paint (server) uses UTC so both sides agree, then it switches. */
export function LocalTime({ iso, mode = "time" }: { iso: string; mode?: "time" | "datetime" }) {
  const mounted = useMounted();
  const d = new Date(iso);
  const opts: Intl.DateTimeFormatOptions = mode === "datetime" ? { dateStyle: "medium", timeStyle: "medium" } : TIME;
  return <time dateTime={iso} suppressHydrationWarning>{d.toLocaleString("en-US", mounted ? opts : { ...opts, timeZone: "UTC" })}{mounted ? "" : " UTC"}</time>;
}

const STAMP = /^\[(?:(\d{4}-\d{2}-\d{2})T)?(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?Z?\]/;

/**
 * A job log. Each line starts with a UTC stamp: [2026-11-30T09:55:12Z], or the older [09:55:12], which has no date.
 * Older stamps take the date the job started and roll to the next day when the clock wraps past midnight.
 */
export function LocalLog({ log, startedAt }: { log: string; startedAt: string }) {
  const mounted = useMounted();
  if (!mounted) return <>{log}</>;
  return <>{localizeLog(log, startedAt)}</>;
}

function localizeLog(log: string, startedAt: string): string {
  let day = new Date(startedAt).toISOString().slice(0, 10);
  let last = -1;
  return log
    .split("\n")
    .map((line) => {
      const m = STAMP.exec(line);
      if (!m) return line;
      const secs = Number(m[2]) * 3600 + Number(m[3]) * 60 + Number(m[4]);
      if (m[1]) day = m[1];
      else if (secs < last) day = new Date(Date.parse(`${day}T00:00:00Z`) + 86400_000).toISOString().slice(0, 10);
      last = secs;
      const at = new Date(`${day}T${m[2]}:${m[3]}:${m[4]}Z`);
      return `[${at.toLocaleTimeString(undefined, TIME)}]${line.slice(m[0].length)}`;
    })
    .join("\n");
}

/** Turns "08:00 UTC" in a sentence into "08:00 UTC (1:30 PM your time)". */
export function LocalizeUtc({ text }: { text: string }) {
  const mounted = useMounted();
  if (!mounted) return <>{text}</>;
  return (
    <>
      {text.replace(/\b(\d{1,2}):(\d{2}) UTC/g, (_, h: string, m: string) => {
        const d = new Date(Date.UTC(2026, 0, 1, Number(h), Number(m)));
        return `${h.padStart(2, "0")}:${m} UTC (${d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })} your time)`;
      })}
    </>
  );
}

/** Hint under an hour-of-day field: what that UTC hour is for the viewer. */
export function LocalHour({ hour, minute = 0 }: { hour: number; minute?: number }) {
  const mounted = useMounted();
  if (!mounted) return null;
  const d = new Date(Date.UTC(2026, 0, 1, hour, minute));
  return <>{d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", timeZoneName: "short" })} for you.</>;
}
