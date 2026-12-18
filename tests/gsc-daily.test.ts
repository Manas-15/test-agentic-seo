import http from "node:http";
import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";

// Daily Search Console pull and the "pages going up and down" numbers, with a fake Google API.
process.env.PGLITE_DIR = "memory://";
process.env.GSC_API_BASE = "http://localhost:4567";

const day = (n: number) => new Date(Date.now() - n * 86400_000).toISOString().slice(0, 10);

describe("daily Search Console pull and movers", () => {
  const LAST = 2;
  const clicksFor = (page: string, age: number) =>
    page === "/up" ? Math.max(0, 20 - age) : page === "/down" ? 5 + age : page === "/flat" ? 3 : page === "/new" ? (age === 0 ? 4 : 0) : 0;
  const requests: { startDate: string; endDate: string; dimensions: string[]; startRow: number; rowLimit: number }[] = [];
  let bump = 0;
  let server: http.Server;
  let m: Record<string, any> = {};
  let db: any, schema: any, site: any, ctx: any, queued: any[], lastDay: string;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => {
        res.setHeader("content-type", "application/json");
        if (req.url === "/token") return res.end(JSON.stringify({ access_token: "tok", expires_in: 3600 }));
        expect(req.url ?? "").toMatch(/\/webmasters\/v3\/sites\/sc-domain%3Aacme\.test\/searchAnalytics\/query/);
        expect(req.headers.authorization).toBe("Bearer tok");
        const body = JSON.parse(raw);
        requests.push(body);
        const rows: { keys: string[]; clicks: number; impressions: number; ctr: number; position: number }[] = [];
        for (let age = 0; ; age++) {
          const date = day(LAST + age);
          if (date < body.startDate) break;
          if (date > body.endDate) continue;
          const pages = ["/up", "/down", "/flat", "/new"].filter((p) => clicksFor(p, age) > 0);
          if (body.dimensions.length === 1) {
            if (age === 5) continue;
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

    const { getDb, schema: s } = await import("@/db");
    schema = s;
    db = await getDb();
    const { encryptSecrets } = await import("@/lib/crypto");
    const { defaultSiteConfig } = await import("@/lib/site-config");
    m.buildContext = (await import("@/lib/agents/context")).buildContext;
    m.syncGscDaily = (await import("@/lib/agents/gsc-daily")).syncGscDaily;
    m.schedulerTick = (await import("@/lib/jobs/scheduler")).schedulerTick;
    Object.assign(m, await import("@/lib/performance"));

    const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    const sa = JSON.stringify({ client_email: "bot@acme.iam.gserviceaccount.com", private_key: privateKey.export({ type: "pkcs8", format: "pem" }), token_uri: "http://localhost:4567/token" });
    const [user] = await db.insert(schema.users).values({ email: `gsc-${Date.now()}@agenticseo.test`, passwordHash: "x" }).returning();
    const config = defaultSiteConfig();
    config.gsc.property = "sc-domain:acme.test";
    config.schedule.enabled = false;
    [site] = await db
      .insert(schema.sites)
      .values({ ownerId: user.id, name: "Acme", siteUrl: "https://acme.test", cmsType: "manual", config, secrets: encryptSecrets({ gscServiceAccountJson: sa }) })
      .returning();
    ctx = m.buildContext(db, site, () => {}, { jobType: "gsc_daily" });
  });

  afterAll(() => {
    server.close();
  });

  it("the scheduler queues the daily pull even when the agent schedule is off", async () => {
    await m.schedulerTick(db);
    queued = await db.select().from(schema.jobs).where(and(eq(schema.jobs.siteId, site.id), eq(schema.jobs.type, "gsc_daily")));
    expect(queued).toHaveLength(1);
  });

  it("backfills 90 days on the first pull (minus the gap day)", async () => {
    const r1 = await m.syncGscDaily(ctx);
    expect(requests[0].startDate).toBe(day(91));
    expect(requests[0].endDate).toBe(day(2));
    expect(requests.map((r) => r.dimensions.join("+"))).toEqual(["date", "date+page"]);
    expect(r1.latestDay).toBe(day(2));
    expect(r1.days).toBe(89);
    lastDay = (await m.latestGscDay(db, site.id))!;
    expect(lastDay).toBe(day(2));
  });

  it("re-reads the last 10 days on later pulls and updates rows in place without duplicates", async () => {
    bump = 1;
    requests.length = 0;
    await m.syncGscDaily(ctx);
    expect(requests[0].startDate).toBe(day(11));
    const [newest] = await db
      .select()
      .from(schema.gscDaily)
      .where(and(eq(schema.gscDaily.siteId, site.id), eq(schema.gscDaily.date, lastDay), eq(schema.gscDaily.page, "https://acme.test/up")));
    expect(newest.clicks).toBe(21);
    const rowsForDay = await db.select().from(schema.gscDaily).where(and(eq(schema.gscDaily.siteId, site.id), eq(schema.gscDaily.date, lastDay)));
    expect(rowsForDay).toHaveLength(5);
    const [s] = await db.select().from(schema.sites).where(eq(schema.sites.id, site.id));
    expect(s.lastGscDailyAt).toBeTruthy();
  });

  it("builds a 28-day series in order, with zero for the day Google left out", async () => {
    const series = await m.siteSeries(db, site.id, lastDay, 28);
    expect(series).toHaveLength(28);
    expect(series.at(-1)!.date).toBe(lastDay);
    expect(series.at(-6)!.clicks).toBe(0);
    const wk = m.sumPeriod(series.slice(-7));
    expect(wk.ctr > 0 && wk.position === 8).toBe(true);
  });

  it("ranks day-over-day movers: biggest rise first, new pages have no %, unchanged pages are flat", async () => {
    const dod = m.splitMovers(await m.pageMoves(db, site.id, lastDay, "day", "clicks"));
    expect(dod.up.map((x: { page: string }) => x.page)).toEqual(["https://acme.test/new", "https://acme.test/up"]);
    expect(dod.up[0].pct).toBeNull();
    expect(dod.up[1].delta).toBe(1);
    expect(dod.down.map((x: { page: string }) => x.page)).toEqual(["https://acme.test/down"]);
    expect(dod.down[0].delta).toBe(-1);
    expect(dod.flat).toBe(1);
  });

  it("computes week-over-week clicks, position and impression movers", async () => {
    const wow = await m.pageMoves(db, site.id, lastDay, "week", "clicks");
    const up = wow.find((x: { page: string }) => x.page === "https://acme.test/up")!;
    expect(up.cur.clicks).toBe(126);
    expect(up.prev.clicks).toBe(13 + 12 + 11 + 10 + 9 + 8 + 7 + 3);
    expect(up.cur.position).toBe(5);
    const impr = m.splitMovers(await m.pageMoves(db, site.id, lastDay, "week", "impressions"));
    expect(impr.up[0].page).toBe("https://acme.test/up");
  });

  it("returns sparklines for the expected 14 days", async () => {
    const sparks = await m.pageSparks(db, site.id, ["https://acme.test/up"], lastDay, 14, "clicks");
    expect(sparks.get("https://acme.test/up")).toEqual([8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21].map((v, i) => (i < 4 ? v - 1 : v)));
  });

  it("does not queue a second pull the same day, but queues again the next day", async () => {
    await db.update(schema.jobs).set({ status: "done" }).where(eq(schema.jobs.id, queued[0].id));
    await m.schedulerTick(db);
    const again = await db.select().from(schema.jobs).where(and(eq(schema.jobs.siteId, site.id), eq(schema.jobs.type, "gsc_daily")));
    expect(again).toHaveLength(1);
    await m.schedulerTick(db, new Date(Date.now() + 21 * 3600_000));
    const tomorrow = await db.select().from(schema.jobs).where(and(eq(schema.jobs.siteId, site.id), eq(schema.jobs.type, "gsc_daily")));
    expect(tomorrow).toHaveLength(2);
  });
});
