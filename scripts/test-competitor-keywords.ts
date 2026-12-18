// Tests the competitor keyword analysis against a fake DataForSEO. Run: npm run test:competitor-keywords
import http from "node:http";
import crypto from "node:crypto";
import assert from "node:assert/strict";
import { and, eq } from "drizzle-orm";

(globalThis as { crypto?: unknown }).crypto ??= crypto.webcrypto;
process.env.PGLITE_DIR = "memory://";
process.env.DATAFORSEO_API_BASE = "http://localhost:4569/v3";

type Item = { keyword: string; volume: number; rank: number; url: string; difficulty?: number };
const DATA: Record<string, Item[]> = {
  "acme.test": [
    { keyword: "seo audit tool", volume: 900, rank: 4, url: "https://acme.test/audit" },
    { keyword: "keyword research", volume: 2000, rank: 40, url: "https://acme.test/kw" },
  ],
  "rival.test": [
    { keyword: "seo audit tool", volume: 900, rank: 2, url: "https://rival.test/a" },
    { keyword: "keyword research", volume: 2000, rank: 6, url: "https://rival.test/k" },
    { keyword: "ai writing assistant", volume: 4000, rank: 8, url: "https://rival.test/w", difficulty: 55 },
    { keyword: "rival pricing", volume: 700, rank: 1, url: "https://rival.test/p" },
  ],
  "second.test": [{ keyword: "ai writing assistant", volume: 4000, rank: 12, url: "https://second.test/w", difficulty: 55 }],
};
const requests: { target: string; filters: unknown }[] = [];

async function main() {
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      res.setHeader("content-type", "application/json");
      assert.match(req.url ?? "", /dataforseo_labs\/google\/ranked_keywords\/live$/);
      const [body] = JSON.parse(raw);
      requests.push({ target: body.target, filters: body.filters });
      const items = (DATA[body.target] ?? []).filter((i) => i.rank <= (body.filters[0][2] as number)).map((i) => ({
        keyword_data: { keyword: i.keyword, keyword_info: { search_volume: i.volume, cpc: 1 }, keyword_properties: { keyword_difficulty: i.difficulty ?? 30 }, search_intent_info: { main_intent: "informational" } },
        ranked_serps_element: { serp_item: { rank_group: i.rank, url: i.url } },
      }));
      res.end(JSON.stringify({ status_code: 20000, status_message: "Ok.", tasks: [{ status_code: 20000, status_message: "Ok.", result: [{ items }] }] }));
    });
  });
  await new Promise<void>((r) => server.listen(4569, r));

  const { getDb, schema } = await import("../src/db");
  const { encryptSecrets } = await import("../src/lib/crypto");
  const { defaultSiteConfig } = await import("../src/lib/site-config");
  const { buildContext } = await import("../src/lib/agents/context");
  const { runCompetitorAnalysis } = await import("../src/lib/agents/competitor-keywords");
  const { schedulerTick } = await import("../src/lib/jobs/scheduler");

  const db = await getDb();
  const [user] = await db.insert(schema.users).values({ email: `gap-${Date.now()}@agenticseo.test`, passwordHash: "x" }).returning();
  const config = defaultSiteConfig();
  config.business.competitors = "Rival - https://rival.test\nSecond - https://www.second.test";
  const [site] = await db.insert(schema.sites).values({ ownerId: user.id, name: "Acme", siteUrl: "https://www.acme.test", cmsType: "manual", config, secrets: encryptSecrets({ dataforseoLogin: "a", dataforseoPassword: "b" }) }).returning();

  // ---- 1. The scheduler queues the monthly analysis once ----
  await schedulerTick(db);
  await schedulerTick(db);
  const queued = await db.select().from(schema.jobs).where(and(eq(schema.jobs.siteId, site.id), eq(schema.jobs.type, "competitors")));
  assert.equal(queued.length, 1);

  // ---- 2. The analysis ----
  const ctx = buildContext(db, site, () => {}, { jobType: "competitors" });
  const r = await runCompetitorAnalysis(ctx);
  assert.deepEqual(requests.map((q) => q.target), ["acme.test", "rival.test", "second.test"], "own site first, www removed");
  assert.equal(requests[1].filters instanceof Array, true);
  assert.equal(r.gaps, 2);
  const rows = await db.select().from(schema.competitorKeywords).where(eq(schema.competitorKeywords.siteId, site.id));
  const by = Object.fromEntries(rows.map((g) => [g.keyword, g]));
  assert.equal(by["ai writing assistant"].kind, "missing");
  assert.equal(by["ai writing assistant"].competitors.length, 2);
  assert.equal(by["keyword research"].kind, "weak");
  assert.equal(by["keyword research"].ourPosition, 40);
  assert.equal(by["seo audit tool"], undefined, "we rank above the competitor");
  assert.equal(by["rival pricing"], undefined, "a brand search is not a gap");

  // ---- 3. A ticket keeps its link when the analysis runs again ----
  const [ticket] = await db.insert(schema.tickets).values({ siteId: site.id, number: 1, type: "new_content", source: "research", title: "t", keyword: "ai writing assistant" }).returning();
  await db.update(schema.competitorKeywords).set({ ticketId: ticket.id }).where(eq(schema.competitorKeywords.id, by["ai writing assistant"].id));
  DATA["acme.test"].push({ keyword: "keyword research", volume: 2000, rank: 3, url: "https://acme.test/kw2" }); // we now beat the competitor
  await runCompetitorAnalysis(ctx);
  const again = await db.select().from(schema.competitorKeywords).where(eq(schema.competitorKeywords.siteId, site.id));
  assert.deepEqual(again.map((g) => g.keyword), ["ai writing assistant"], "the gap we closed is gone");
  assert.equal(again[0].ticketId, ticket.id);

  // ---- 4. Missing setup gives a clear message ----
  const bare = buildContext(db, { ...site, secrets: encryptSecrets({}) }, () => {}, { jobType: "competitors" });
  await assert.rejects(() => runCompetitorAnalysis(bare), /DataForSEO/);
  const noRivals = defaultSiteConfig();
  const nr = buildContext(db, { ...site, config: noRivals }, () => {}, { jobType: "competitors" });
  await assert.rejects(() => runCompetitorAnalysis(nr), /No competitors/);

  server.close();
  console.log("COMPETITOR KEYWORDS PASS");
  process.exit(0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
