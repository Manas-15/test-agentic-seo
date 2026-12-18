import "server-only";

export type PageConversionRow = { path: string; pageviews: number; convertingSessions: number };

type Cfg = { host: string; projectId: string; apiKey: string };

async function hogql(cfg: Cfg, query: string): Promise<unknown[][]> {
  const host = cfg.host.replace(/\/$/, "");
  const res = await fetch(`${host}/api/projects/${encodeURIComponent(cfg.projectId)}/query/`, {
    method: "POST",
    headers: { authorization: `Bearer ${cfg.apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({ query: { kind: "HogQLQuery", query } }),
  });
  if (!res.ok) throw new Error(`PostHog error ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = (await res.json()) as { results?: unknown[][] };
  return data.results ?? [];
}

function quote(s: string) {
  return `'${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
}

/**
 * For each page path: pageviews in the window, and the number of sessions that viewed
 * the page and fired the conversion event in the same session (assisted conversions).
 */
export async function pageConversions(cfg: Cfg, conversionEvent: string, days = 30): Promise<PageConversionRow[]> {
  const ev = quote(conversionEvent);
  const rows = await hogql(
    cfg,
    `
    SELECT
      properties.$pathname AS path,
      count() AS pageviews,
      count(DISTINCT if(properties.$session_id IN (
        SELECT properties.$session_id FROM events
        WHERE event = ${ev} AND timestamp > now() - INTERVAL ${days} DAY
      ), properties.$session_id, NULL)) AS converting_sessions
    FROM events
    WHERE event = '$pageview' AND timestamp > now() - INTERVAL ${days} DAY
    GROUP BY path
    ORDER BY converting_sessions DESC, pageviews DESC
    LIMIT 500`,
  );
  return rows
    .map((r) => ({ path: String(r[0] ?? ""), pageviews: Number(r[1] ?? 0), convertingSessions: Number(r[2] ?? 0) }))
    .filter((r) => r.path);
}

export async function posthogTest(cfg: Cfg, conversionEvent: string) {
  const rows = await hogql(
    cfg,
    `SELECT count() FROM events WHERE event = ${quote(conversionEvent || "$pageview")} AND timestamp > now() - INTERVAL 30 DAY`,
  );
  return `Connected. ${rows[0]?.[0] ?? 0} "${conversionEvent || "$pageview"}" events in the last 30 days.`;
}
