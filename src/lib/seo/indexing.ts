// Turns a Search Console URL Inspection result into a plain diagnosis: is the problem technical (send to developers)
// or about the content (write or rewrite the page). Pure functions, client-safe.

export type Category = "technical" | "content" | "discovery" | "ok" | "unknown";

export type Diagnosis = { category: Category; reason: string; fix: string };

export type InspectionResult = {
  verdict?: string;
  coverageState?: string;
  indexingState?: string;
  robotsTxtState?: string;
  pageFetchState?: string;
};

const TECHNICAL: { match: RegExp; reason: string; fix: string }[] = [
  {
    match: /robots\.txt|disallowed/i,
    reason: "robots.txt blocks Google from this page.",
    fix: "Developers: remove the Disallow rule for this path in robots.txt, or allow it, then request indexing again.",
  },
  {
    match: /noindex/i,
    reason: "The page has a noindex instruction.",
    fix: "Developers: remove the noindex meta tag or X-Robots-Tag header for this page, then request indexing again.",
  },
  {
    match: /not found|404/i,
    reason: "The page returns a 404 (not found).",
    fix: "Developers: restore the page, or add a 301 redirect to the right page from the old address.",
  },
  {
    match: /redirect/i,
    reason: "The page redirects, or the redirect is broken.",
    fix: "Developers: make the redirect point straight to the final page, with no chains or loops.",
  },
  {
    match: /5xx|server error|server_error/i,
    reason: "The server returned an error when Google fetched the page.",
    fix: "Developers: check the server logs for this URL and fix the error. Google retries after the fix.",
  },
  {
    match: /401|403|unauthorized|forbidden|access/i,
    reason: "The page requires a login or blocks Google's access.",
    fix: "Developers: make the page public to Googlebot, with no login or IP block for crawlers.",
  },
  {
    match: /canonical|duplicate/i,
    reason: "Google sees this page as a duplicate and picks another page as the main one.",
    fix: "Developers: set the canonical tag to this page's own address, and check that the sitemap lists the same address.",
  },
  {
    match: /crawl anomaly|crawl issue/i,
    reason: "Google hit a crawl problem on this page.",
    fix: "Developers: check the server and CDN logs for this URL, then request indexing again.",
  },
];

const CONTENT: { match: RegExp; reason: string; fix: string }[] = [
  {
    match: /soft 404|soft_404/i,
    reason: "The page looks empty or like an error page to Google.",
    fix: "Writer: add the real content for this page, with an answer to the main question near the top.",
  },
  {
    match: /crawled.*not indexed|crawled - currently not indexed/i,
    reason: "Google read the page and chose not to keep it. The content is usually too thin or too close to other pages.",
    fix: "Writer: rewrite or extend the page. Answer the main question first, add specific facts and examples, and link it from related pages.",
  },
  {
    match: /discovered.*not indexed|discovered - currently not indexed/i,
    reason: "Google knows about the page but has not crawled it yet. This is often low priority, with few links pointing to it.",
    fix: "Writer: make the page worth a crawl by adding a clear answer and link it from two or three related pages on the site.",
  },
];

/** Diagnoses one inspected URL. Technical checks come first, because they block indexing outright. */
export function diagnose(r: InspectionResult): Diagnosis {
  const state = r.coverageState ?? "";
  const indexed = /submitted and indexed|indexed, not submitted|alternate page/i.test(state) || r.verdict === "PASS";
  if (indexed && !/alternate/i.test(state) && r.verdict === "PASS") {
    return { category: "ok", reason: "Indexed.", fix: "Nothing to do." };
  }
  if (/alternate page with proper canonical/i.test(state)) {
    return { category: "ok", reason: "Google treats this as an alternate of another page, with the right canonical.", fix: "Nothing to do." };
  }
  if (r.robotsTxtState === "DISALLOWED") {
    return { category: "technical", ...TECHNICAL[0] };
  }
  if (r.pageFetchState === "SOFT_404") {
    return { category: "content", ...CONTENT[0] };
  }
  for (const rule of TECHNICAL) {
    if (rule.match.test(state) || (rule.match.test(r.pageFetchState ?? "") && r.pageFetchState !== "SUCCESSFUL")) {
      return { category: "technical", reason: rule.reason, fix: rule.fix };
    }
  }
  for (const rule of CONTENT) {
    if (rule.match.test(state)) return { category: "content", reason: rule.reason, fix: rule.fix };
  }
  if (/unknown to google/i.test(state)) {
    return {
      category: "discovery",
      reason: "Google has never seen this address. Usually the page is missing from the sitemap, and no other page links to it yet.",
      fix: "Step 1 (developers): add this page to the sitemap.xml file. Step 2 (writer): link to it from two related pages on your site. Then in Search Console, open URL Inspection, paste the address and click Request indexing.",
    };
  }
  if (state) {
    return {
      category: "unknown",
      reason: `Google reports: ${state}.`,
      fix: "Check this page in Search Console's URL Inspection tool. Send it to a developer if it is a technical error, or write a ticket if it is about the content.",
    };
  }
  return { category: "unknown", reason: "No indexing information came back for this page.", fix: "Run the check again. If it still returns nothing, check the page in Search Console." };
}
