// Tests the daily Search Console pull and the "pages going up and down" numbers with a fake Google API. Run: npm run test:gsc
import http from "node:http";
import crypto from "node:crypto";
import assert from "node:assert/strict";
import { and, eq } from "drizzle-orm";

process.env.PGLITE_DIR = "memory://";
process.env.GSC_API_BASE = "http://localhost:4567";

const day = (n: number) => new Date(Date.now() - n * 86400_000).toISOString().slice(0, 10);

async function main() {
  const { getDb, schema } = await import("../src/db");
  const { encryptSecrets } = await import("../src/lib/crypto");
  const { defaultSiteConfig } = await import("../src/lib/site-config");
  const { buildContext } = await import("../src/lib/agents/context");
  const { syncGscDaily } = await import("../src/lib/agents/gsc-daily");
  const { schedulerTick } = await import("../src/lib/jobs/scheduler");
  const { latestGscDay, siteSeries, pageMoves, splitMovers, pageSparks, sumPeriod } = await import("../src/lib/performance");

  // ---- Fake Google: token endpoint + searchAnalytics ----
  // Pages over the last days (index 0 = newest day, 2 days ago):
  //   /up   rises 1 click a day, /down falls, /flat stays, /new only has the newest day. Site total has a gap day.
  const LAST = 2;
  const clicksFor = (page: string, age: number) =>
    page === "/up" ? Math.max(0, 20 - age) : page === "/down" ? 5 + age : page === "/flat" ? 3 : page === "/new" ? (age === 0 ? 4 : 0) : 0;
  const requests: { startDate: string; endDate: string; dimensions: string[]; startRow: number }[] = [];
  let bump = 0; // added to every number on the second pull, to prove upserts
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      res.setHeader("content-type", "application/json");
      if (req.url === "/token") return res.end(JSON.stringify({ access_token: "tok", expires_in: 3600 }));
      assert.match(req.url ?? "", /\/webmasters\/v3\/sites\/sc-domain%3Aacme\.test\/searchAnalytics\/query/);
      assert.equal(req.headers.authorization, "Bearer tok");
      const body = JSON.parse(raw);
      requests.push(body);
      const rows: { keys: string[]; clicks: number; impressions: number; ctr: number; position: number }[] = [];
      for (let age = 0; ; age++) {
        const date = day(LAST + age);
        if (date < body.startDate) break;
        if (date > body.endDate) continue;
        const pages = ["/up", "/down", "/flat", "/new"].filter((p) => clicksFor(p, age) > 0);
        if (body.dimensions.length === 1) {
          if (age === 5) continue; // Google leaves out days with no impressions
          const c = pages.reduce((n, p) => n + clicksFor(p, age), 0) + bump;
          rows.push({ keys: [date], clicks: c, impressions: c * 10, ctr: 0.1, position: 8 });
        } else {
          for (const p of pages) {
            const c = clicksFor(p, age) + bump;
            rows.push({ keys: [date, `https://acme.test${p}`], clicks: c, impressions: c * 10, ctr: 0.1, position: p === "/up" ? 5 : 12 });
          }
        }
      }
      res.end(JSON.stringify({ rows: rows.slice(body.startRow, body.startRow + body.rowLimit) }));
    });
  });
  await new Promise<void>((r) => server.listen(4567, r));

  const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const sa = JSON.stringify({
    client_email: "bot@acme.iam.gserviceaccount.com",
    private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
    token_uri: "http://localhost:4567/token",
  });

  const db = await getDb();
  const [user] = await db.insert(schema.users).values({ email: `gsc-${Date.now()}@agenticseo.test`, passwordHash: "x" }).returning();
  const config = defaultSiteConfig();
  config.gsc.property = "sc-domain:acme.test";
  config.schedule.enabled = false; // the daily pull runs even when the agent schedule is off
  const [site] = await db
    .insert(schema.sites)
    .values({ ownerId: user.id, name: "Acme", siteUrl: "https://acme.test", cmsType: "manual", config, secrets: encryptSecrets({ gscServiceAccountJson: sa }) })
    .returning();

  // ---- 1. Scheduler queues the daily pull ----
  await schedulerTick(db);
  const queued = await db.select().from(schema.jobs).where(and(eq(schema.jobs.siteId, site.id), eq(schema.jobs.type, "gsc_daily")));
  assert.equal(queued.length, 1, "daily pull queued with the schedule off");

  // ---- 2. First pull: 90 days of history ----
  const ctx = buildContext(db, site, () => {}, { jobType: "gsc_daily" });
  const r1 = await syncGscDaily(ctx);
  assert.equal(requests[0].startDate, day(91));
  assert.equal(requests[0].endDate, day(2));
  assert.deepEqual(requests.map((r) => r.dimensions.join("+")), ["date", "date+page"]);
  assert.equal(r1.latestDay, day(2));
  assert.equal(r1.days, 89, "90 days minus the gap day");
  const lastDay = (await latestGscDay(db, site.id))!;
  assert.equal(lastDay, day(2));

  // ---- 3. Second pull: only the recent days, and it updates rows in place ----
  bump = 1;
  requests.length = 0;
  await syncGscDaily(ctx);
  assert.equal(requests[0].startDate, day(11), "later pulls re-read 10 days");
  const [newest] = await db
    .select()
    .from(schema.gscDaily)
    .where(and(eq(schema.gscDaily.siteId, site.id), eq(schema.gscDaily.date, lastDay), eq(schema.gscDaily.page, "https://acme.test/up")));
  assert.equal(newest.clicks, 21, "upsert replaced the value (20 + 1)");
  const rowsForDay = await db.select().from(schema.gscDaily).where(and(eq(schema.gscDaily.siteId, site.id), eq(schema.gscDaily.date, lastDay)));
  assert.equal(rowsForDay.length, 5, "no duplicates: site total + 4 pages");
  const [s] = await db.select().from(schema.sites).where(eq(schema.sites.id, site.id));
  assert.ok(s.lastGscDailyAt, "last pull time saved");

  // ---- 4. Site series: gap day is zero, dates in order ----
  const series = await siteSeries(db, site.id, lastDay, 28);
  assert.equal(series.length, 28);
  assert.equal(series.at(-1)!.date, lastDay);
  assert.equal(series.at(-6)!.clicks, 0, "the day Google left out counts as zero");
  const wk = sumPeriod(series.slice(-7));
  assert.ok(wk.ctr > 0 && wk.position === 8);

  // ---- 5. Day over day ----
  const dod = splitMovers(await pageMoves(db, site.id, lastDay, "day", "clicks"));
  assert.deepEqual(dod.up.map((m) => m.page), ["https://acme.test/new", "https://acme.test/up"], "biggest rise first");
  assert.equal(dod.up[0].pct, null, "a new page has no % change");
  assert.equal(dod.up[1].delta, 1);
  assert.deepEqual(dod.down.map((m) => m.page), ["https://acme.test/down"]);
  assert.equal(dod.down[0].delta, -1);
  assert.equal(dod.flat, 1, "/flat did not move");

  // ---- 6. Week over week ----
  const wow = await pageMoves(db, site.id, lastDay, "week", "clicks");
  const up = wow.find((m) => m.page === "https://acme.test/up")!;
  // Last 7 days: ages 0-6 -> (20..14)+1 each = 126; the 7 before: ages 7-13 -> (13..7)+1, and only ages 7-9 got the +1.
  assert.equal(up.cur.clicks, 126);
  assert.equal(up.prev.clicks, 13 + 12 + 11 + 10 + 9 + 8 + 7 + 3);
  assert.equal(up.cur.position, 5);
  const impr = splitMovers(await pageMoves(db, site.id, lastDay, "week", "impressions"));
  assert.equal(impr.up[0].page, "https://acme.test/up");

  // ---- 7. Sparklines ----
  const sparks = await pageSparks(db, site.id, ["https://acme.test/up"], lastDay, 14, "clicks");
  assert.deepEqual(sparks.get("https://acme.test/up"), [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21].map((v, i) => (i < 4 ? v - 1 : v)));

  // ---- 8. No second pull the same day ----
  await db.update(schema.jobs).set({ status: "done" }).where(eq(schema.jobs.id, queued[0].id));
  await schedulerTick(db);
  const again = await db.select().from(schema.jobs).where(and(eq(schema.jobs.siteId, site.id), eq(schema.jobs.type, "gsc_daily")));
  assert.equal(again.length, 1, "not queued twice in one day");
  await schedulerTick(db, new Date(Date.now() + 21 * 3600_000));
  const tomorrow = await db.select().from(schema.jobs).where(and(eq(schema.jobs.siteId, site.id), eq(schema.jobs.type, "gsc_daily")));
  assert.equal(tomorrow.length, 2, "queued again the next day");

  server.close();
  console.log("GSC DAILY PASS: scheduler (daily, schedule off), 90-day backfill, 10-day refresh with upsert, gap days, day-over-day and week-over-week movers, new pages, sparklines");
  process.exit(0);
}

main().catch((e) => {
  console.error("GSC DAILY FAIL:", e);
  process.exit(1);
});
