import { and, eq } from "drizzle-orm";

// The content emails end to end on an in-memory database: the queries, the schedule, and the sender.
process.env.PGLITE_DIR = "memory://";
process.env.APP_SECRET = "test-secret-for-content-email-db";
process.env.LIFECYCLE_EMAIL_MODE = "log";
process.env.APP_URL = "http://localhost:3000";

// Monday 9 Nov 2026, 08:00 UTC: the weekly emails are due, and the daily one too.
const NOW = new Date("2026-11-09T08:00:00Z");
const DAY = 86_400_000;
const dayStr = (offsetDays: number) => new Date(NOW.getTime() + offsetDays * DAY).toISOString().slice(0, 10);

async function loadMods() {
  const { getDb, schema } = await import("@/db");
  return {
    db: await getDb(),
    schema,
    withDefaults: (await import("@/lib/site-config")).withDefaults,
    readyItems: (await import("@/lib/content-email/data")).readyItems,
    aiAnswerReports: (await import("@/lib/content-email/data")).aiAnswerReports,
    impactReports: (await import("@/lib/content-email/data")).impactReports,
    buildContentEmail: (await import("@/lib/content-email/build")).buildContentEmail,
    enqueueContentEmails: (await import("@/lib/content-email/schedule")).enqueueContentEmails,
    sendDueLifecycleEmails: (await import("@/lib/lifecycle/dispatch")).sendDueLifecycleEmails,
  };
}

describe("content emails end to end", () => {
  let m: Awaited<ReturnType<typeof loadMods>>;
  let alice: string;
  let bob: string;
  let acmeId: string;

  beforeAll(async () => {
    m = await loadMods();
    const [a] = await m.db
      .insert(m.schema.users)
      .values({ email: "alice@example.com", name: "alice", passwordHash: "x", notifications: {}, createdAt: NOW })
      .returning({ id: m.schema.users.id });
    alice = a.id;
    const [b] = await m.db
      .insert(m.schema.users)
      .values({ email: "bob@example.com", name: "bob", passwordHash: "x", notifications: {}, createdAt: NOW })
      .returning({ id: m.schema.users.id });
    bob = b.id;

    const [acme] = await m.db
      .insert(m.schema.sites)
      .values({
        ownerId: alice,
        name: "Acme Payroll",
        siteUrl: "https://acme.test",
        cmsType: "manual",
        config: m.withDefaults({ gsc: { property: "sc-domain:acme.test", clientEmail: "" } }),
      })
      .returning({ id: m.schema.sites.id });
    acmeId = acme.id;

    // Search Console: the site total for the last 14 days (page = ""), and the published page for the same days.
    const publishedUrl = "https://acme.test/payroll-guide";
    const totals = [];
    const pageRows = [];
    for (let d = -13; d <= -1; d++) {
      const date = dayStr(d);
      totals.push({ siteId: acmeId, date, page: "", clicks: 10, impressions: 100, ctr: 0.1, position: 8 });
      const cur = d >= -7;
      pageRows.push({ siteId: acmeId, date, page: publishedUrl, clicks: cur ? 5 : 2, impressions: 50, ctr: 0.1, position: 6 });
    }
    await m.db.insert(m.schema.gscDaily).values([...totals, ...pageRows]);

    const [p1] = await m.db
      .insert(m.schema.aiPrompts)
      .values({ siteId: acmeId, prompt: "best payroll software for small business", demand: 900, demandSource: "Google monthly searches" })
      .returning({ id: m.schema.aiPrompts.id });
    // This week: named in 2 of 3 ChatGPT runs. Last week: named in none.
    await m.db.insert(m.schema.aiPromptChecks).values([
      { siteId: acmeId, promptId: p1.id, engine: "chatgpt", mentioned: true, competitors: ["Rival A"], createdAt: new Date(NOW.getTime() - 1 * DAY) },
      { siteId: acmeId, promptId: p1.id, engine: "chatgpt", mentioned: true, competitors: [], createdAt: new Date(NOW.getTime() - 2 * DAY) },
      { siteId: acmeId, promptId: p1.id, engine: "chatgpt", mentioned: false, competitors: ["Rival A"], createdAt: new Date(NOW.getTime() - 3 * DAY) },
      { siteId: acmeId, promptId: p1.id, engine: "chatgpt", mentioned: false, competitors: [], createdAt: new Date(NOW.getTime() - 9 * DAY) },
    ]);

    await m.db.insert(m.schema.tickets).values([
      { siteId: acmeId, number: 4, type: "new_content", source: "research", title: "Payroll for small teams", keyword: "payroll small teams", status: "ready" },
      {
        siteId: acmeId,
        number: 7,
        type: "new_content",
        source: "research",
        title: "Payroll guide",
        keyword: "payroll guide",
        status: "published",
        publishedUrl: publishedUrl,
        completedAt: new Date(NOW.getTime() - 2 * DAY),
      },
    ]);
  });

  it("lists the ready article for its owner, and nothing for an account without sites", async () => {
    const ready = await m.readyItems(m.db, alice);
    expect(ready.map((r) => r.number)).toEqual([4]);
    expect(await m.readyItems(m.db, bob)).toEqual([]);
  });

  it("reports the AI answers for this week against last week", async () => {
    const reports = await m.aiAnswerReports(m.db, alice, NOW);
    expect(reports).toHaveLength(1);
    expect(reports[0].summary.runs).toBe(3);
    expect(reports[0].summary.visible).toBe(2);
    expect(reports[0].summary.prevRuns).toBe(1);
    expect(reports[0].summary.competitors[0].name).toBe("Rival A");
  });

  it("reports the published article's Google clicks, this week against last week", async () => {
    const reports = await m.impactReports(m.db, alice);
    expect(reports).toHaveLength(1);
    expect(reports[0].searchConnected).toBe(true);
    expect(reports[0].items[0].clicks).toBe(35);
    // Last week's window (6 seeded days at 2 clicks; the 7th day is outside the seed).
    expect(reports[0].items[0].prevClicks).toBe(12);
    expect(await m.impactReports(m.db, bob)).toEqual([]);
  });

  it("builds an email only when there is something to report", async () => {
    const row = (kind: "ready" | "ai-answers" | "impact", userId: string) =>
      ({ kind, userId, token: "tok", step: `${kind}-test` }) as unknown as Parameters<typeof m.buildContentEmail>[1];
    expect((await m.buildContentEmail(m.db, row("ready", alice), "alice@example.com", NOW))?.subject).toBe("1 article ready to publish");
    expect(await m.buildContentEmail(m.db, row("ready", bob), "bob@example.com", NOW)).toBeNull();
    expect(await m.buildContentEmail(m.db, row("impact", bob), "bob@example.com", NOW)).toBeNull();
  });

  it("queues each content email once per period, and sends or skips it when it is due", async () => {
    // Three kinds for each of the two accounts (the switches are on by default).
    expect(await m.enqueueContentEmails(m.db, NOW)).toBe(6);
    expect(await m.enqueueContentEmails(m.db, NOW)).toBe(0);

    await m.sendDueLifecycleEmails(m.db, NOW);
    const statusOf = async (userId: string, kind: string) =>
      (
        await m.db
          .select({ status: m.schema.emailSends.status })
          .from(m.schema.emailSends)
          .where(and(eq(m.schema.emailSends.userId, userId), eq(m.schema.emailSends.kind, kind as "ready")))
      )[0]?.status;

    expect(await statusOf(alice, "ready")).toBe("sent");
    expect(await statusOf(alice, "ai-answers")).toBe("sent");
    expect(await statusOf(alice, "impact")).toBe("sent");
    // Bob has no sites, so each of his emails has nothing to report and is skipped, not sent empty.
    expect(await statusOf(bob, "ready")).toBe("skipped");
    expect(await statusOf(bob, "impact")).toBe("skipped");
  });
});
