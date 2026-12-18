// Agent readiness of a whole site, following the Agent-Friendly Documentation Spec (afdocs.dev): seven categories,
// each check has a weight (Critical 10, High 7, Medium 4, Low 2). Pass = 1, warn = 0.5, fail = 0, skip = not counted.
// Pure code (no network, no server-only) so the scoring can be tested on its own. The network reads live in
// src/lib/agents/agent-readiness.ts.

export type CheckResult = "pass" | "warn" | "fail" | "skip";
export type Weight = "critical" | "high" | "medium" | "low";
export type CategoryKey =
  | "discoverability"
  | "markdown"
  | "page_size"
  | "structure"
  | "url_stability"
  | "observability"
  | "authentication";

export const CATEGORIES: { key: CategoryKey; label: string; what: string }[] = [
  { key: "discoverability", label: "Content discoverability", what: "Whether agents can find and navigate the docs through llms.txt." },
  { key: "markdown", label: "Markdown availability", what: "Whether agents can get pages as markdown instead of HTML." },
  { key: "page_size", label: "Page size & truncation", what: "Whether pages have server-rendered content and fit within agent limits." },
  { key: "structure", label: "Content structure", what: "Whether the real content starts early in the page, not after the styling and scripts." },
  { key: "url_stability", label: "URL stability", what: "Whether missing pages return a real 404 instead of a 200 'not found' page." },
  { key: "observability", label: "Observability", what: "Whether llms.txt lists the pages that exist on the site." },
  { key: "authentication", label: "Authentication", what: "Whether the docs can be read without logging in." },
];

export const WEIGHT_POINTS: Record<Weight, number> = { critical: 10, high: 7, medium: 4, low: 2 };

export type ReadinessCheck = {
  id: string;
  category: CategoryKey;
  name: string;
  weight: Weight;
  result: CheckResult;
  /** What we found, in plain words. */
  message: string;
  /** What to change when the check does not pass. */
  fix: string;
};

export type ReadinessReport = {
  checkedAt: string;
  /** Overall score out of 100 and its letter grade. */
  score: number;
  grade: string;
  categories: { key: CategoryKey; label: string; score: number; grade: string; checks: number }[];
  checks: ReadinessCheck[];
  /** Pages sampled for the page-level checks. */
  sampled: string[];
};

// --- Inputs, gathered by the runner ---------------------------------------------------------------------------------

export type Probe = { status: number; type: string; body: string };

export type ReadinessInput = {
  origin: string;
  /** Pages from the inventory, root-relative paths or full URLs. */
  inventoryPaths: string[];
  /** Sample of pages, fetched as HTML. status 0 = could not be reached. */
  pages: { url: string; status: number; html: string; /** Same page requested as markdown (url + .md). */ md?: Probe; /** Same page requested with Accept: text/markdown. */ negotiated?: Probe }[];
  llmsTxt?: Probe;
  /** A made-up path, to see how the site answers unknown URLs. */
  badUrlStatus: number;
  /** Status of the llms.txt links, sampled. */
  llmsLinks: { url: string; status: number }[];
  /** Results of the auth probe per sampled page: true when gated (401/403, login redirect or login form). */
  gated: boolean[];
};

// --- Helpers -----------------------------------------------------------------------------------------------------------

/** Visible text of an HTML document: no scripts, styles or tags. */
export function visibleText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export const gradeOf = (score: number) => (score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : "F");

const isMarkdown = (p?: Probe) => !!p && p.status === 200 && /markdown|text\/plain/i.test(p.type);

function normalizePath(u: string, origin: string): string {
  try {
    const url = new URL(u, origin);
    return (url.pathname.replace(/\/+$/, "") || "/").toLowerCase();
  } catch {
    return u;
  }
}

/** Links in llms.txt: "- [Title](url): note" lines and any other markdown link. */
export function llmsLinks(body: string): string[] {
  return [...body.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)].map((m) => m[1]);
}

// --- The checks --------------------------------------------------------------------------------------------------------

export function evaluateReadiness(input: ReadinessInput, now = new Date()): ReadinessReport {
  const checks: ReadinessCheck[] = [];
  const add = (c: ReadinessCheck) => checks.push(c);
  const reached = input.pages.filter((p) => p.status === 200 && p.html);
  const llms = input.llmsTxt;
  const llmsOk = !!llms && llms.status === 200 && llms.body.trim().length > 0;

  // 1. Content discoverability
  add({
    id: "llms-txt-exists",
    category: "discoverability",
    name: "llms.txt exists",
    weight: "critical",
    result: llmsOk ? "pass" : "fail",
    message: llmsOk ? `Found at ${input.origin}/llms.txt.` : `No llms.txt at ${input.origin}/llms.txt. Agents cannot see the site's navigation.`,
    fix: "Add an llms.txt file at the root of the domain: an H1 title, a short summary in a blockquote, then sections of markdown links to the main pages.",
  });
  const links = llmsOk ? llmsLinks(llms!.body) : [];
  const hasH1 = llmsOk && /^\s*#\s+\S/m.test(llms!.body);
  add({
    id: "llms-txt-valid",
    category: "discoverability",
    name: "llms.txt has the expected structure",
    weight: "medium",
    result: !llmsOk ? "skip" : links.length === 0 ? "fail" : hasH1 ? "pass" : "warn",
    message: !llmsOk ? "Skipped: no llms.txt." : links.length === 0 ? "llms.txt has no links." : hasH1 ? `${links.length} links under sections.` : "llms.txt has links but no H1 title on the first line.",
    fix: "Start llms.txt with '# Site name', add a '> summary' line, then group the links under '## Section' headings.",
  });
  const size = llmsOk ? llms!.body.length : 0;
  add({
    id: "llms-txt-size",
    category: "discoverability",
    name: "llms.txt is small enough to read in one fetch",
    weight: "high",
    result: !llmsOk ? "skip" : size < 50_000 ? "pass" : size <= 100_000 ? "warn" : "fail",
    message: !llmsOk ? "Skipped: no llms.txt." : `${size.toLocaleString("en-US")} characters.`,
    fix: "Keep llms.txt under 50,000 characters. Link to a smaller set of key pages, and split the rest into section files.",
  });
  const checked = input.llmsLinks;
  const okLinks = checked.filter((l) => l.status === 200).length;
  const linkRate = checked.length ? okLinks / checked.length : 1;
  add({
    id: "llms-txt-links-resolve",
    category: "discoverability",
    name: "llms.txt links work",
    weight: "high",
    result: !llmsOk ? "skip" : checked.length === 0 ? "skip" : linkRate === 1 ? "pass" : linkRate > 0.9 ? "warn" : "fail",
    message: !llmsOk ? "Skipped: no llms.txt." : checked.length === 0 ? "No links to test." : `${okLinks} of ${checked.length} sampled links return 200.`,
    fix: "Remove or update the llms.txt links that return errors or redirects.",
  });

  // 2. Markdown availability
  const mdOk = reached.filter((p) => isMarkdown(p.md)).length;
  add({
    id: "markdown-url-support",
    category: "markdown",
    name: "Pages can be read as markdown (page URL + .md)",
    weight: "high",
    result: reached.length === 0 ? "skip" : mdOk === reached.length ? "pass" : mdOk > 0 ? "warn" : "fail",
    message: reached.length === 0 ? "No pages could be read." : `${mdOk} of ${reached.length} sampled pages return markdown at their .md URL.`,
    fix: "Serve a markdown version of each page at its URL with .md appended (or a source copy in the build output).",
  });
  const negOk = reached.filter((p) => isMarkdown(p.negotiated)).length;
  add({
    id: "content-negotiation",
    category: "markdown",
    name: "Pages return markdown when asked (Accept: text/markdown)",
    weight: "medium",
    result: reached.length === 0 ? "skip" : negOk === reached.length ? "pass" : negOk > 0 ? "warn" : "fail",
    message: reached.length === 0 ? "No pages could be read." : `${negOk} of ${reached.length} sampled pages answer Accept: text/markdown with markdown.`,
    fix: "When a request sends Accept: text/markdown, return the markdown version of the page.",
  });

  // 3. Page size and truncation
  const rendered = reached.map((p) => ({ url: p.url, text: visibleText(p.html).length, shell: /id=["'](__next|__nuxt|root|app)["']/.test(p.html) }));
  const shells = rendered.filter((r) => r.text < 100 || (r.shell && r.text < 300)).length;
  const sparse = rendered.filter((r) => r.text >= 100 && r.text < 300).length;
  add({
    id: "rendering-strategy",
    category: "page_size",
    name: "Pages contain their content without JavaScript",
    weight: "critical",
    result: rendered.length === 0 ? "skip" : shells === 0 && sparse === 0 ? "pass" : shells > rendered.length / 4 ? "fail" : "warn",
    message:
      rendered.length === 0
        ? "No pages could be read."
        : shells === 0 && sparse === 0
          ? "The sampled pages have readable text in the HTML."
          : `${shells} page${shells === 1 ? " is" : "s are"} an empty app shell and ${sparse} ${sparse === 1 ? "is" : "are"} very short, when read without JavaScript.`,
    fix: "Render the page on the server (SSR or static generation). Client-only rendering gives agents an empty shell.",
  });
  const maxHtml = Math.max(0, ...reached.map((p) => p.html.length));
  add({
    id: "page-size-html",
    category: "page_size",
    name: "HTML pages fit in agent truncation limits",
    weight: "high",
    result: reached.length === 0 ? "skip" : maxHtml < 50_000 ? "pass" : maxHtml <= 100_000 ? "warn" : "fail",
    message: reached.length === 0 ? "No pages could be read." : `Largest sampled HTML page: ${maxHtml.toLocaleString("en-US")} characters.`,
    fix: "Cut inline CSS and JavaScript from the page and move the content to the top. Keep each HTML page under 50,000 characters.",
  });
  const starts = reached.map((p) => {
    const m = p.html.search(/<main|<article|<h1/i);
    return m < 0 ? 1 : m / p.html.length;
  });
  const worstStart = Math.max(0, ...starts);
  add({
    id: "content-start-position",
    category: "structure",
    name: "The content starts near the top of the page",
    weight: "medium",
    result: reached.length === 0 ? "skip" : worstStart < 0.1 ? "pass" : worstStart <= 0.5 ? "warn" : "fail",
    message: reached.length === 0 ? "No pages could be read." : `The content starts ${Math.round(worstStart * 100)}% of the way down the largest sampled page.`,
    fix: "Put the main content in <main> or <article>, and load large styles and scripts after it.",
  });

  // 4. URL stability
  const bad = input.badUrlStatus;
  add({
    id: "http-status-codes",
    category: "url_stability",
    name: "Missing pages return a real 404",
    weight: "high",
    result: bad === 404 || bad === 410 ? "pass" : bad === 200 ? "fail" : "warn",
    message:
      bad === 200
        ? "A made-up URL returns 200 OK. Agents read the error page as if it were docs."
        : bad === 404 || bad === 410
          ? "A made-up URL returns a real 404."
          : `A made-up URL returned ${bad || "no response"}, so the 404 behaviour could not be measured.`,
    fix: "Return HTTP 404 for pages that do not exist, not a 200 page that says 'not found'.",
  });

  // 5. Observability
  const inv = new Set(input.inventoryPaths.map((p) => normalizePath(p, input.origin)));
  const listed = new Set(links.map((l) => normalizePath(l, input.origin)));
  const covered = [...inv].filter((p) => listed.has(p)).length;
  const coverage = inv.size ? covered / inv.size : 0;
  add({
    id: "llms-txt-coverage",
    category: "observability",
    name: "llms.txt lists the pages on the site",
    weight: "medium",
    result: !llmsOk ? "skip" : inv.size === 0 ? "skip" : coverage >= 0.95 ? "pass" : coverage >= 0.8 ? "warn" : "fail",
    message: !llmsOk ? "Skipped: no llms.txt." : inv.size === 0 ? "No pages known to compare with." : `llms.txt lists ${covered} of ${inv.size} known pages (${Math.round(coverage * 100)}%).`,
    fix: "Add the missing pages to llms.txt, or regenerate it from the sitemap when pages change.",
  });

  // 6. Authentication
  const gatedCount = input.gated.filter(Boolean).length;
  const gatedRate = input.gated.length ? gatedCount / input.gated.length : 0;
  add({
    id: "auth-gate-detection",
    category: "authentication",
    name: "Docs can be read without logging in",
    weight: "critical",
    result: input.gated.length === 0 ? "skip" : gatedCount === 0 ? "pass" : gatedRate > 0.5 ? "fail" : "warn",
    message: input.gated.length === 0 ? "No pages could be read." : `${gatedCount} of ${input.gated.length} sampled pages need a login (401/403, login redirect or login form).`,
    fix: "Make public documentation pages readable without a login. Keep only private pages behind sign-in.",
  });

  return buildReport(checks, input.pages.map((p) => p.url), now);
}

/** Score = weighted average of the checks that ran (pass 1, warn 0.5, fail 0). Skipped checks are not counted. */
export function buildReport(checks: ReadinessCheck[], sampled: string[], now = new Date()): ReadinessReport {
  const ran = checks.filter((c) => c.result !== "skip");
  const value = (c: ReadinessCheck) => (c.result === "pass" ? 1 : c.result === "warn" ? 0.5 : 0);
  const pct = (list: ReadinessCheck[]) => {
    const total = list.reduce((n, c) => n + WEIGHT_POINTS[c.weight], 0);
    return total ? Math.round((list.reduce((n, c) => n + WEIGHT_POINTS[c.weight] * value(c), 0) / total) * 100) : 0;
  };
  const score = pct(ran);
  return {
    checkedAt: now.toISOString(),
    score,
    grade: gradeOf(score),
    categories: CATEGORIES.map((cat) => {
      const list = ran.filter((c) => c.category === cat.key);
      const s = pct(list);
      return { key: cat.key, label: cat.label, score: s, grade: list.length ? gradeOf(s) : "-", checks: list.length };
    }),
    checks,
    sampled,
  };
}
