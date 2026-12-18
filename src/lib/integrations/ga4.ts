import "server-only";
import { googleAccessToken } from "./google-auth";
import type { PageConversionRow } from "./posthog";

const SCOPE = "https://www.googleapis.com/auth/analytics.readonly";

type Report = { rows?: { dimensionValues: { value: string }[]; metricValues: { value: string }[] }[]; rowCount?: number };

async function runReport(serviceAccountJson: string, propertyId: string, body: object): Promise<Report> {
  const id = propertyId.replace(/^properties\//, "").trim();
  if (!/^\d+$/.test(id)) throw new Error("The GA4 property ID is a number, for example 123456789 (Admin > Property details).");
  const token = await googleAccessToken(serviceAccountJson, SCOPE);
  const res = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${id}:runReport`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    if (res.status === 403)
      throw new Error(
        "Google Analytics denied access. In GA4 go to Admin > Property access management and add the service account email as a Viewer. Also turn on the Google Analytics Data API in your Google Cloud project.",
      );
    throw new Error(`Google Analytics error ${res.status}: ${text.slice(0, 300)}`);
  }
  return JSON.parse(text) as Report;
}

const pathOf = (landingPage: string) => (landingPage.split("?")[0].replace(/\/+$/, "") || "/");

/**
 * Sessions and key events (conversions) per landing page, last 30 days.
 * With an event name, only that key event counts; without one, all key events count.
 */
export async function ga4PageConversions(serviceAccountJson: string, propertyId: string, conversionEvent: string): Promise<PageConversionRow[]> {
  const dateRanges = [{ startDate: "30daysAgo", endDate: "yesterday" }];
  const sessions = await runReport(serviceAccountJson, propertyId, {
    dateRanges,
    dimensions: [{ name: "landingPage" }],
    metrics: [{ name: "sessions" }, { name: "keyEvents" }],
    orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
    limit: 1000,
  });
  const rows = new Map<string, PageConversionRow>();
  for (const r of sessions.rows ?? []) {
    const path = pathOf(r.dimensionValues[0].value);
    if (!path.startsWith("/")) continue; // "(not set)"
    const cur = rows.get(path) ?? { path, pageviews: 0, convertingSessions: 0 };
    cur.pageviews += Number(r.metricValues[0].value) || 0;
    cur.convertingSessions += conversionEvent ? 0 : Number(r.metricValues[1].value) || 0;
    rows.set(path, cur);
  }

  if (conversionEvent) {
    const byEvent = await runReport(serviceAccountJson, propertyId, {
      dateRanges,
      dimensions: [{ name: "landingPage" }, { name: "eventName" }],
      metrics: [{ name: "keyEvents" }],
      dimensionFilter: { filter: { fieldName: "eventName", stringFilter: { matchType: "EXACT", value: conversionEvent } } },
      limit: 1000,
    });
    for (const r of byEvent.rows ?? []) {
      const path = pathOf(r.dimensionValues[0].value);
      if (!path.startsWith("/")) continue;
      const cur = rows.get(path) ?? { path, pageviews: 0, convertingSessions: 0 };
      cur.convertingSessions += Number(r.metricValues[0].value) || 0;
      rows.set(path, cur);
    }
  }
  return [...rows.values()].sort((a, b) => b.convertingSessions - a.convertingSessions || b.pageviews - a.pageviews);
}

export async function ga4Test(serviceAccountJson: string, propertyId: string, conversionEvent: string) {
  const rows = await ga4PageConversions(serviceAccountJson, propertyId, conversionEvent);
  const conv = rows.reduce((n, r) => n + r.convertingSessions, 0);
  const sessions = rows.reduce((n, r) => n + r.pageviews, 0);
  return `Connected. Last 30 days: ${sessions} sessions on ${rows.length} landing pages, ${conv} ${conversionEvent ? `"${conversionEvent}"` : "key"} events.`;
}
