import "server-only";
import { googleAccessToken } from "./google-auth";

export type GscRow = { keys: string[]; clicks: number; impressions: number; ctr: number; position: number };

export function isoDate(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * 86400_000).toISOString().slice(0, 10);
}

/** Queries Search Console search analytics. GSC data lags ~2-3 days, so callers should end 3 days ago. */
export async function gscQuery(
  serviceAccountJson: string,
  property: string,
  opts: {
    startDate: string;
    endDate: string;
    dimensions: ("query" | "page" | "country" | "device" | "date")[];
    rowLimit?: number;
    startRow?: number;
  },
): Promise<GscRow[]> {
  const token = await googleAccessToken(serviceAccountJson, "https://www.googleapis.com/auth/webmasters.readonly");
  const base = process.env.GSC_API_BASE || "https://www.googleapis.com";
  const url = `${base}/webmasters/v3/sites/${encodeURIComponent(property)}/searchAnalytics/query`;
  const res = await fetch(url, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({
      startDate: opts.startDate,
      endDate: opts.endDate,
      dimensions: opts.dimensions,
      rowLimit: opts.rowLimit ?? 5000,
      startRow: opts.startRow ?? 0,
      dataState: "final",
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    if (res.status === 403)
      throw new Error(
        `Search Console denied access to ${property}. Add the service account email as a user on this property. ${body.slice(0, 200)}`,
      );
    throw new Error(`Search Console error ${res.status}: ${body.slice(0, 300)}`);
  }
  const data = (await res.json()) as { rows?: GscRow[] };
  return data.rows ?? [];
}

export async function gscTest(serviceAccountJson: string, property: string) {
  const rows = await gscQuery(serviceAccountJson, property, {
    startDate: isoDate(10),
    endDate: isoDate(3),
    dimensions: ["date"],
    rowLimit: 10,
  });
  return `Connected. ${rows.length} days of data returned.`;
}
