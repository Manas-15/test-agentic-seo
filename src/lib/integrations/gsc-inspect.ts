import "server-only";
import { googleAccessToken } from "./google-auth";
import type { InspectionResult } from "@/lib/seo/indexing";

/**
 * Asks Search Console how Google sees one page (URL Inspection API).
 * Quota: about 2,000 inspections a day per property, so each run checks a limited number of pages.
 */
export async function inspectUrl(serviceAccountJson: string, property: string, pageUrl: string): Promise<InspectionResult & { lastCrawlTime?: string; googleCanonical?: string }> {
  const token = await googleAccessToken(serviceAccountJson, "https://www.googleapis.com/auth/webmasters.readonly");
  const base = process.env.GSC_INSPECT_API_BASE || "https://searchconsole.googleapis.com";
  const res = await fetch(`${base}/v1/urlInspection/index:inspect`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ inspectionUrl: pageUrl, siteUrl: property, languageCode: "en-US" }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Search Console inspection failed (${res.status}): ${body.slice(0, 200)}`);
  }
  const data = (await res.json()) as {
    inspectionResult?: {
      indexStatusResult?: {
        verdict?: string;
        coverageState?: string;
        indexingState?: string;
        robotsTxtState?: string;
        pageFetchState?: string;
        lastCrawlTime?: string;
        googleCanonical?: string;
      };
    };
  };
  const s = data.inspectionResult?.indexStatusResult ?? {};
  return {
    verdict: s.verdict,
    coverageState: s.coverageState,
    indexingState: s.indexingState,
    robotsTxtState: s.robotsTxtState,
    pageFetchState: s.pageFetchState,
    lastCrawlTime: s.lastCrawlTime,
    googleCanonical: s.googleCanonical,
  };
}
