import "server-only";
import { eq, and, ne } from "drizzle-orm";
import { schema } from "@/db";
import { evaluateReadiness, llmsLinks, type Probe, type ReadinessInput } from "@/lib/seo/agent-readiness";
import type { AgentContext } from "./context";

// Reads the live site the way an agent would and grades it against the Agent-Friendly Documentation Spec.
// No AI and no credits. Runs inside the site audit job.

const UA = "AgenticSEO-Bot/1.0 (+agent readiness)";
const SAMPLE_PAGES = 5;
const LINKS_TO_TEST = 20;
const MAX_BODY = 1_500_000;

async function probe(url: string, headers: Record<string, string> = {}): Promise<Probe> {
  try {
    const res = await fetch(url, { headers: { "user-agent": UA, ...headers }, signal: AbortSignal.timeout(15_000), redirect: "follow" });
    const body = (await res.text()).slice(0, MAX_BODY);
    return { status: res.status, type: res.headers.get("content-type") ?? "", body };
  } catch {
    return { status: 0, type: "", body: "" };
  }
}

/** Status only, for link checks (we do not need the body). */
async function status(url: string): Promise<number> {
  try {
    const res = await fetch(url, { method: "GET", headers: { "user-agent": UA }, signal: AbortSignal.timeout(10_000), redirect: "follow" });
    await res.body?.cancel();
    return res.status;
  } catch {
    return 0;
  }
}

const LOGIN_PATH = /\/(login|signin|sign-in|log-in|sso|auth)(\/|$|\?)/i;

export async function runAgentReadiness(ctx: AgentContext) {
  const { db, site } = ctx;
  const origin = new URL(site.siteUrl).origin;
  const pages = await db
    .select({ url: schema.pages.url, pageType: schema.pages.pageType })
    .from(schema.pages)
    .where(and(eq(schema.pages.siteId, site.id), ne(schema.pages.pageType, "archive")));
  const inventoryPaths = pages.map((p) => p.url);

  // Sample: the home page first, then pages in inventory order.
  const sample = [...new Set([origin + "/", ...inventoryPaths])].slice(0, SAMPLE_PAGES);
  ctx.log(`Checking agent readiness of ${sample.length} sample page${sample.length === 1 ? "" : "s"} and llms.txt`);

  const sampled = await Promise.all(
    sample.map(async (url) => {
      const html = await probe(url, { accept: "text/html" });
      const mdUrl = new URL(url).pathname === "/" ? `${origin}/index.md` : url.replace(/\/$/, "") + ".md";
      const md = await probe(mdUrl, { accept: "text/markdown" });
      const negotiated = await probe(url, { accept: "text/markdown" });
      const gated =
        html.status === 401 || html.status === 403 || /type=["']password["']/i.test(html.body) || (LOGIN_PATH.test(new URL(url).pathname) && html.status !== 200);
      return { url, status: html.status, html: html.body, md, negotiated, gated };
    }),
  );

  const llmsTxt = await probe(`${origin}/llms.txt`, { accept: "text/plain, text/markdown" });
  const links = llmsTxt.status === 200 ? llmsLinks(llmsTxt.body).slice(0, LINKS_TO_TEST) : [];
  const linkStatuses = await Promise.all(
    links.map(async (l) => ({ url: l, status: await status(new URL(l, origin).toString()) })),
  );

  const badUrlStatus = await status(`${origin}/agentic-seo-missing-${Date.now().toString(36)}/page-that-does-not-exist`);

  const input: ReadinessInput = {
    origin,
    inventoryPaths,
    pages: sampled.map((s) => ({ url: s.url, status: s.status, html: s.html, md: s.md, negotiated: s.negotiated })),
    llmsTxt,
    badUrlStatus,
    llmsLinks: linkStatuses,
    gated: sampled.map((s) => s.gated),
  };
  const report = evaluateReadiness(input);
  await db.update(schema.sites).set({ agentReadiness: report }).where(eq(schema.sites.id, site.id));
  const failing = report.checks.filter((c) => c.result === "fail").length;
  ctx.log(`Agent readiness ${report.score}/100 (${report.grade}). ${failing} check${failing === 1 ? "" : "s"} failing.`);
  return { score: report.score, grade: report.grade, failing };
}
