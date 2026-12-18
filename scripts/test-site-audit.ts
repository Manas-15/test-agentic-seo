// Tests the site audit job (pages, scores, tickets, weekly schedule) and the AI article review (scores, credits) against a local fake site. Run: npm run test:site-audit
import http from "node:http";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";

(globalThis as { crypto?: unknown }).crypto ??= crypto.webcrypto;

process.env.PGLITE_DIR = "memory://";
const PORT = 4568;
const ORIGIN = `http://localhost:${PORT}`;

const words = (n: number) => "useful sentence about the topic ".repeat(Math.ceil(n / 5));
const page = (head: string, body: string) => `<!doctype html><html lang="en"><head>${head}<meta name="viewport" content="width=device-width"><link rel="canonical" href="CANON"></head><body><main>${body}</main></body></html>`;
const good = (path: string) =>
  page(
    `<title>A good article title for ${path} here</title><meta name="description" content="${"A clear description of the page that is long enough to be useful to a reader. ".repeat(2)}"><meta property="og:title" content="x"><meta property="og:image" content="/i.png"><script type="application/ld+json">{"@type":"Article"}</script>`,
    `<h1>Good article</h1><p>${words(500)}</p><a href="/blog/a">a</a><a href="/blog/b">b</a><a href="/blog/c">c</a>`,
  ).replace("CANON", `${ORIGIN}${path}`);
const PAGES: Record<string, string> = {
  "/blog/good": good("/blog/good"),
  "/blog/hidden": page(`<title>Hidden article about something specific</title><meta name="robots" content="noindex">`, `<h1>Hidden</h1><p>${words(500)}</p>`).replace("CANON", `${ORIGIN}/blog/hidden`),
  "/blog/thin": page(`<title>Thin</title>`, `<p>${words(40)}</p>`).replace("CANON", `${ORIGIN}/blog/thin`),
};

async function main() {
  const server = http.createServer((req, res) => {
    if (req.url === "/sitemap.xml") {
      res.setHeader("content-type", "application/xml");
      return res.end(`<urlset>${Object.keys(PAGES).map((p) => `<url><loc>${ORIGIN}${p}</loc></url>`).join("")}</urlset>`);
    }
    if (req.url === "/robots.txt") return res.end("");
    const html = PAGES[req.url ?? ""];
    if (!html) {
      res.statusCode = 404;
      return res.end("not found");
    }
    res.setHeader("content-type", "text/html");
    res.end(html);
  });
  await new Promise<void>((r) => server.listen(PORT, r));

  const { getDb, schema } = await import("../src/db");
  const { encryptSecrets } = await import("../src/lib/crypto");
  const { defaultSiteConfig } = await import("../src/lib/site-config");
  const { buildContext } = await import("../src/lib/agents/context");
  const { runSiteAudit } = await import("../src/lib/agents/site-audit");
  const { runContentReview } = await import("../src/lib/agents/content-review");
  const { schedulerTick } = await import("../src/lib/jobs/scheduler");

  const db = await getDb();
  const [user] = await db.insert(schema.users).values({ email: `audit-${Date.now()}@agenticseo.test`, passwordHash: "x", plan: "starter", credits: 20 }).returning();
  const config = defaultSiteConfig();
  config.schedule.enabled = true;
  const [site] = await db.insert(schema.sites).values({ ownerId: user.id, name: "Local", siteUrl: ORIGIN, cmsType: "manual", config, secrets: encryptSecrets({}) }).returning();

  // ---- 1. The scheduler queues the weekly audit, once ----
  await schedulerTick(db);
  await schedulerTick(db);
  const queued = await db.select().from(schema.jobs).where(and(eq(schema.jobs.siteId, site.id), eq(schema.jobs.type, "site_audit")));
  assert.equal(queued.length, 1, "one weekly audit queued");
  assert.equal(queued[0].trigger, "schedule");

  // ---- 2. The audit reads the sitemap, scores pages, and makes tickets ----
  const ctx = buildContext(db, site, () => {}, { jobType: "site_audit" });
  const r = await runSiteAudit(ctx);
  assert.equal(r.audited, 3);
  const rows = await db.select().from(schema.pages).where(eq(schema.pages.siteId, site.id));
  const by = Object.fromEntries(rows.map((p) => [p.path, p]));
  assert.equal(by["/blog/good"].seoScore, 100, JSON.stringify(by["/blog/good"].seoIssues));
  assert.ok(by["/blog/hidden"].seoIssues.some((i) => i.code === "noindex"));
  assert.ok((by["/blog/thin"].seoScore ?? 100) < 70);
  assert.equal(by["/blog/good"].wordCount! > 400, true);

  const tickets = await db.select().from(schema.tickets).where(eq(schema.tickets.siteId, site.id));
  const hidden = tickets.find((t) => t.targetUrl === `${ORIGIN}/blog/hidden`);
  assert.equal(hidden?.type, "technical");
  assert.equal(hidden?.status, "needs_human");
  const thin = tickets.find((t) => t.targetUrl === `${ORIGIN}/blog/thin`);
  assert.equal(thin?.status, "backlog", "content fixes wait for the user, they cost credits");
  assert.equal(tickets.find((t) => t.targetUrl === `${ORIGIN}/blog/good`), undefined);

  // ---- 3. A second run does not duplicate tickets ----
  await runSiteAudit(ctx);
  assert.equal((await db.select().from(schema.tickets).where(eq(schema.tickets.siteId, site.id))).length, tickets.length);

  // ---- 4. Same title on two pages is flagged ----
  PAGES["/blog/copy"] = PAGES["/blog/good"];
  await db.update(schema.pages).set({ auditedAt: null }).where(eq(schema.pages.siteId, site.id));
  await db.insert(schema.pages).values({ siteId: site.id, url: `${ORIGIN}/blog/copy`, path: "/blog/copy", pageType: "blog" });
  await runSiteAudit(ctx);
  const dup = await db.select().from(schema.pages).where(and(eq(schema.pages.siteId, site.id), eq(schema.pages.path, "/blog/copy")));
  assert.ok(dup[0].seoIssues.some((i) => i.code === "title_duplicate"));

  // ---- 5. The AI article review: score, credits, refund on skip ----
  let calls = 0;
  const fake = {
    label: "fake/model",
    text: async () => "",
    batchJson: async () => {
      throw new Error("unused");
    },
    json: async () => {
      calls++;
      return { areaScores: { intent: 4, depth: 3, structure: 4, voice: 5, accuracy: 4, freshness: 2 }, summary: "Solid but dated.", strengths: ["Clear"], fixes: [{ priority: 1, fix: "Update the examples", why: "They are old" }], mainKeyword: "good article", action: "refresh" };
    },
  };
  const rctx = { ...buildContext(db, site, () => {}, { jobType: "content_review" }), llm: () => fake as never };
  const before = (await db.select().from(schema.users).where(eq(schema.users.id, user.id)))[0].credits;
  const rr = await runContentReview(rctx);
  const after = (await db.select().from(schema.users).where(eq(schema.users.id, user.id)))[0].credits;
  // /blog/thin has too little text and is refunded, /blog/hidden and /blog/good and /blog/copy are reviewed.
  assert.equal(rr.reviewed, calls);
  assert.ok(rr.reviewed >= 2, `reviewed ${rr.reviewed}`);
  assert.equal(before - after, rr.reviewed, "one credit per reviewed article, skipped pages refunded");
  const [reviewed] = await db.select().from(schema.pages).where(and(eq(schema.pages.siteId, site.id), eq(schema.pages.path, "/blog/good")));
  assert.equal(reviewed.contentScore, 73, "(4+3+4+5+4+2)/30");
  assert.equal(reviewed.contentReview?.action, "refresh");

  // ---- 6. Out of credits stops the review with a clear message ----
  await db.update(schema.users).set({ credits: 0 }).where(eq(schema.users.id, user.id));
  await db.update(schema.pages).set({ contentReviewedAt: null }).where(eq(schema.pages.siteId, site.id));
  await assert.rejects(() => runContentReview(rctx), /credit/i);

  server.close();
  console.log("SITE AUDIT PASS");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
