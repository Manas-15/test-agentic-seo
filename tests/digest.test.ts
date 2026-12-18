import { and, eq } from "drizzle-orm";

// Account digest end to end on an in-memory database.
process.env.PGLITE_DIR = "memory://";
process.env.APP_SECRET = "test-secret-for-digest";
process.env.LIFECYCLE_EMAIL_MODE = "off";
process.env.APP_URL = "http://localhost:3000";

// Monday 26 Oct 2026. The newest Search Console day in the seed is Sunday 25 Oct.
const MON_0800 = new Date("2026-10-26T01:30:00Z"); // 07:00 IST
const MON_0700 = new Date("2026-10-26T01:00:00Z");
const NEXT_MON_0800 = new Date("2026-11-02T01:30:00Z");

async function loadMods() {
  const { getDb, schema } = await import("@/db");
  const schedule = await import("@/lib/digest/schedule");
  return {
    db: await getDb(),
    schema,
    ...schedule,
    buildDigestData: (await import("@/lib/digest/data")).buildDigestData,
    renderDigest: (await import("@/lib/digest/render")).renderDigest,
    digestStats: (await import("@/lib/digest/stats")).digestStats,
    sendDueLifecycleEmails: (await import("@/lib/lifecycle/dispatch")).sendDueLifecycleEmails,
    trackedLink: (await import("@/lib/lifecycle/render")).trackedLink,
    withDefaults: (await import("@/lib/site-config")).withDefaults,
    openPixel: (await import("@/app/api/mail/open/[token]/route")).GET,
    clickGet: (await import("@/app/api/mail/click/[token]/route")).GET,
    unsubGet: (await import("@/app/api/mail/unsubscribe/[token]/route")).GET,
  };
}

describe("digest schedule rules", () => {
  it("uses ISO week keys, with Sunday in the week that started Monday", async () => {
    const { isoWeekKey } = await import("@/lib/digest/schedule");
    expect(isoWeekKey(new Date("2026-10-26T12:00:00Z"))).toBe("2026-W44");
    expect(isoWeekKey(new Date("2026-11-01T23:00:00Z"))).toBe("2026-W44");
  });

  it("makes the weekly digest due on Monday at 01:30 UTC (07:00 IST), not before", async () => {
    const { currentDigestPeriod } = await import("@/lib/digest/schedule");
    expect(currentDigestPeriod(new Date("2026-10-26T01:29:00Z"), "weekly")).toBeNull();
    expect(currentDigestPeriod(new Date("2026-10-26T01:30:00Z"), "weekly")?.key).toBe("2026-W44");
  });

  it("makes the daily digest due at 01:30 UTC (07:00 IST) the same day, not before", async () => {
    const { currentDigestPeriod } = await import("@/lib/digest/schedule");
    expect(currentDigestPeriod(new Date("2026-10-27T01:29:00Z"), "daily")).toBeNull();
    expect(currentDigestPeriod(new Date("2026-10-27T01:30:00Z"), "daily")?.key).toBe("2026-10-27");
  });
});

describe("digest end to end", () => {
  let m: Awaited<ReturnType<typeof loadMods>>;
  let alice: string, bob: string, carol: string, dan: string, acmeId: string;
  let ticketIds: Record<number, string> = {};
  const rowOf = async (userId: string) => (await m.db.select().from(m.schema.emailSends).where(eq(m.schema.emailSends.userId, userId)))[0];
  let aliceData: Awaited<ReturnType<typeof m.buildDigestData>>;
  let acmeData: (typeof aliceData)["sites"][number];

  beforeAll(async () => {
    m = await loadMods();
    const mkUser = async (email: string, notifications: Record<string, boolean> = {}) => {
      const [u] = await m.db
        .insert(m.schema.users)
        .values({ email, name: email.split("@")[0], passwordHash: "x", notifications, createdAt: MON_0800 })
        .returning({ id: m.schema.users.id });
      return u.id;
    };
    alice = await mkUser("alice@example.com", { digestDaily: false });
    bob = await mkUser("bob@example.com", { digestDaily: false });
    carol = await mkUser("carol@example.com", { digest: false });
    dan = await mkUser("dan@example.com", { digestDaily: true });

    const [acme] = await m.db
      .insert(m.schema.sites)
      .values({
        ownerId: alice,
        name: "Acme Payroll",
        siteUrl: "https://acme.test",
        cmsType: "manual",
        config: m.withDefaults({ gsc: { property: "sc-domain:acme.test", clientEmail: "" }, analytics: { provider: "ga4", ga4PropertyId: "123", ga4ConversionEvent: "" } }),
      })
      .returning({ id: m.schema.sites.id });
    acmeId = acme.id;
    await m.db
      .insert(m.schema.sites)
      .values({ ownerId: alice, name: "Beta Shop", siteUrl: "https://beta.test", cmsType: "manual", config: m.withDefaults({}) });

    const gsc = [];
    for (let i = 0; i < 14; i++) {
      const date = new Date(Date.UTC(2026, 9, 12 + i)).toISOString().slice(0, 10);
      const cur = i >= 7;
      gsc.push({ siteId: acmeId, date, page: "", clicks: cur ? 100 : 50, impressions: cur ? 1000 : 2000, ctr: 0.05, position: 8 });
    }
    await m.db.insert(m.schema.gscDaily).values(gsc);
    await m.db.insert(m.schema.pages).values([
      { siteId: acmeId, url: "https://acme.test/", path: "/", pageviews: 100, conversions: 3 },
      { siteId: acmeId, url: "https://acme.test/pricing", path: "/pricing", pageviews: 50, conversions: 2 },
    ]);
    await m.db.insert(m.schema.aiPrompts).values([
      ...[100, 200, 300, 400, 500, 600].map((demand, i) => ({ siteId: acmeId, prompt: `Best payroll software option ${i + 1}`, demand, demandSource: "Google monthly searches" })),
      { siteId: acmeId, prompt: "Inactive prompt", demand: 900, demandSource: "Google monthly searches", active: false },
    ]);

    const tk = (number: number, status: string, extra: Record<string, unknown> = {}) => ({
      siteId: acmeId,
      number,
      type: "new_content" as const,
      source: "research" as const,
      title: `Article ${number}`,
      keyword: `keyword ${number}`,
      status: status as "todo",
      ...extra,
    });
    const inserted = await m.db
      .insert(m.schema.tickets)
      .values([
        tk(3, "needs_human"),
        tk(4, "ready"),
        tk(5, "todo", { priority: 1, score: 9 }),
        tk(6, "todo", { priority: 2, score: 5 }),
        tk(7, "published", { completedAt: new Date(MON_0800.getTime() - 2 * 86_400_000) }),
      ])
      .returning({ id: m.schema.tickets.id, number: m.schema.tickets.number });
    ticketIds = Object.fromEntries(inserted.map((t) => [t.number, t.id]));
    await m.db.insert(m.schema.reviewNotes).values([
      { siteId: acmeId, ticketId: ticketIds[5], authorName: "Sam", body: "Add a pricing table", status: "open" },
      { siteId: acmeId, ticketId: ticketIds[5], authorName: "Sam", body: "Check the intro", status: "open" },
    ]);
  });

  it("queues nothing while email mode is off", async () => {
    expect(await m.enqueueDigests(m.db, MON_0800)).toBe(0);
  });

  it("queues one digest per due account, and not twice in one period", async () => {
    process.env.LIFECYCLE_EMAIL_MODE = "log";
    expect(await m.enqueueDigests(m.db, MON_0700)).toBe(0);
    expect(await m.enqueueDigests(m.db, MON_0800)).toBe(3);
    expect(await m.enqueueDigests(m.db, MON_0800)).toBe(0);
    expect((await rowOf(alice)).kind).toBe("digest");
    expect((await rowOf(alice)).step).toBe("digest-2026-W44");
    expect(await rowOf(carol)).toBeUndefined();
    expect((await m.db.select().from(m.schema.emailSends).where(eq(m.schema.emailSends.userId, dan)))[0].step).toBe("digest-2026-10-26");
  });

  it("sends the three digests through the log transport", async () => {
    const log = console.log;
    console.log = () => {};
    try {
      await m.sendDueLifecycleEmails(m.db, MON_0800);
    } finally {
      console.log = log;
    }
    const sent = await m.db.select().from(m.schema.emailSends).where(and(eq(m.schema.emailSends.kind, "digest"), eq(m.schema.emailSends.status, "sent")));
    expect(sent).toHaveLength(3);
    expect(sent.every((r) => r.transport === "log" && r.subject.length > 0)).toBe(true);
  });

  it("builds the numbers: clicks, impressions, board, next up and analytics", async () => {
    aliceData = await m.buildDigestData(m.db, alice, MON_0800);
    acmeData = aliceData.sites.find((s) => s.name === "Acme Payroll")!;
    expect(acmeData.clicks?.value).toBe(700);
    expect(acmeData.clicks?.previous).toBe(350);
    expect(Math.round((acmeData.clicks?.changePct ?? 0) * 100)).toBe(100);
    expect(Math.round((acmeData.impressions?.changePct ?? 0) * 100)).toBe(-50);
    expect(acmeData.board.needsHuman).toBe(1);
    expect(acmeData.board.ready).toBe(1);
    expect(acmeData.board.toDo).toBe(2);
    expect(acmeData.publishedThisWeek).toBe(1);
    expect(acmeData.nextUp.map((t) => t.number)).toEqual([5, 6]);
    expect(acmeData.analytics?.conversions).toBe(5);
    expect(acmeData.analytics?.pageviews).toBe(150);
  });

  it("does not invent numbers for a site with nothing connected", async () => {
    const beta = aliceData.sites.find((s) => s.name === "Beta Shop")!;
    expect(beta.searchConnected).toBe(false);
    expect(beta.clicks).toBeNull();
    expect(beta.analytics).toBeNull();
  });

  it("lists the top five active prompts by demand, leaving out inactive ones", async () => {
    expect(aliceData.prompts.map((p) => p.demand)).toEqual([600, 500, 400, 300, 200]);
  });

  it("lists the action items for the board, review notes and drafts", async () => {
    const titles = aliceData.actions.map((a) => `${a.title} | ${a.reason}`);
    expect(titles.some((t) => t.startsWith("#3") && t.includes("could not finish"))).toBe(true);
    expect(titles.some((t) => t.startsWith("#4") && t.includes("Publish it on your site"))).toBe(true);
    expect(titles.some((t) => t.startsWith("#5") && t.includes("2 open review notes"))).toBe(true);
  });

  it("renders the week-over-week lines, the not-connected note, and the unsubscribe link", async () => {
    const { html = "", text, subject } = m.renderDigest(aliceData, { to: "alice@example.com", token: (await rowOf(alice)).token, frequency: "weekly" });
    expect(text).toContain("Clicks from Google, last 7 days to 2026-10-25: 700 (up 100% on the week before).");
    expect(text).toContain("Impressions in Google, last 7 days: 7,000 (down 50% on the week before).");
    expect(text).toContain("Search Console is not connected");
    expect(text).toContain("Stop this digest:");
    expect(text).not.toContain("Inactive prompt");
    expect(subject).toMatch(/need you/);
    expect(html).toContain("<html");
  });

  it("says so for an account with no sites", async () => {
    const bobData = await m.buildDigestData(m.db, bob, MON_0800);
    const text = m.renderDigest(bobData, { to: "bob@example.com", token: (await rowOf(bob)).token, frequency: "weekly" }).text;
    expect(text).toContain("You have no sites yet");
  });

  it("records the open and the click against the send", async () => {
    const aliceRow = await rowOf(alice);
    await m.openPixel(new Request("http://localhost/api/mail/open"), { params: Promise.resolve({ token: aliceRow.token }) });
    const clickRes = await m.clickGet(new Request(m.trackedLink(aliceRow.token, "/sites")), { params: Promise.resolve({ token: aliceRow.token }) });
    expect(clickRes.status).toBe(302);
    const stats = await m.digestStats(m.db);
    expect(stats.totals.sent).toBe(3);
    expect(stats.totals.opened).toBe(1);
    expect(stats.totals.clicked).toBe(1);
  });

  it("turns off the digest only when unsubscribed", async () => {
    const aliceRow = await rowOf(alice);
    const res = await m.unsubGet(new Request("http://localhost/api/mail/unsubscribe"), { params: Promise.resolve({ token: aliceRow.token }) });
    expect(res.status).toBe(200);
    const [u] = await m.db.select({ n: m.schema.users.notifications }).from(m.schema.users).where(eq(m.schema.users.id, alice));
    expect(u.n.digest).toBe(false);
    expect(u.n.tips).toBeUndefined();
  });

  it("next Monday queues only bob and dan, once each, and sends them", async () => {
    expect(await m.enqueueDigests(m.db, NEXT_MON_0800)).toBe(2);
    expect(await m.enqueueDigests(m.db, new Date("2026-11-02T20:00:00Z"))).toBe(0);
    await m.sendDueLifecycleEmails(m.db, NEXT_MON_0800);
    const stats = await m.digestStats(m.db);
    expect(stats.totals.sent).toBe(5);
    expect(stats.totals.accounts).toBe(3);
    expect(stats.totals.clicked).toBe(1);
    expect(stats.recent).toHaveLength(5);
  });
});
