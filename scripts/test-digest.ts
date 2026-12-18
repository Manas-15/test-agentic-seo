// Tests the account digest end to end on an in-memory database: which accounts get one and when (weekly on Monday
// 08:00 UTC, daily when chosen), at most one per period, the numbers it prints, open and click tracking, and
// unsubscribe. Writes the rendered email to DIGEST_PREVIEW_FILE (default .data/digest-preview.html) to look at in a browser.
// Run: npm run test:digest
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { and, eq } from "drizzle-orm";

process.env.PGLITE_DIR = "memory://";
process.env.APP_SECRET = "test-secret-for-digest";
process.env.LIFECYCLE_EMAIL_MODE = "off";
process.env.APP_URL = "http://localhost:3000";

const PREVIEW = process.env.DIGEST_PREVIEW_FILE ?? ".data/digest-preview.html";

// Monday 26 Oct 2026. The newest Search Console day in the seed is Sunday 25 Oct.
const MON_0800 = new Date("2026-10-26T01:30:00Z"); // 07:00 IST
const MON_0700 = new Date("2026-10-26T01:00:00Z");
const NEXT_MON_0800 = new Date("2026-11-02T01:30:00Z");

async function main() {
  const { getDb, schema } = await import("../src/db");
  const { currentDigestPeriod, enqueueDigests, isoWeekKey } = await import("../src/lib/digest/schedule");
  const { buildDigestData } = await import("../src/lib/digest/data");
  const { renderDigest } = await import("../src/lib/digest/render");
  const { digestStats } = await import("../src/lib/digest/stats");
  const { sendDueLifecycleEmails } = await import("../src/lib/lifecycle/dispatch");
  const { trackedLink } = await import("../src/lib/lifecycle/render");
  const { withDefaults } = await import("../src/lib/site-config");
  const { GET: openPixel } = await import("../src/app/api/mail/open/[token]/route");
  const { GET: clickGet } = await import("../src/app/api/mail/click/[token]/route");
  const { GET: unsubGet } = await import("../src/app/api/mail/unsubscribe/[token]/route");

  // Period rules, checked directly.
  assert.equal(isoWeekKey(new Date("2026-10-26T12:00:00Z")), "2026-W44");
  assert.equal(isoWeekKey(new Date("2026-11-01T23:00:00Z")), "2026-W44", "Sunday belongs to the week that started Monday");
  assert.equal(currentDigestPeriod(MON_0700, "weekly"), null, "not due before Monday 01:30 UTC");
  assert.equal(currentDigestPeriod(MON_0800, "weekly")?.key, "2026-W44");
  assert.equal(currentDigestPeriod(new Date("2026-10-27T01:29:00Z"), "daily"), null, "daily is not due before 01:30 UTC");
  assert.equal(currentDigestPeriod(new Date("2026-10-27T01:30:00Z"), "daily")?.key, "2026-10-27", "daily is due at 01:30 UTC");

  const db = await getDb();
  const now = MON_0800;

  // Accounts.
  const mkUser = async (email: string, notifications: Record<string, boolean> = {}) => {
    const [u] = await db
      .insert(schema.users)
      .values({ email, name: email.split("@")[0], passwordHash: "x", notifications, createdAt: now })
      .returning({ id: schema.users.id });
    return u.id;
  };
  const alice = await mkUser("alice@example.com", { digestDaily: false });
  const bob = await mkUser("bob@example.com", { digestDaily: false });
  const carol = await mkUser("carol@example.com", { digest: false });
  const dan = await mkUser("dan@example.com", { digestDaily: true });

  // Alice's sites: Acme has Search Console, analytics and a board. Beta has nothing connected.
  const [acme] = await db
    .insert(schema.sites)
    .values({
      ownerId: alice,
      name: "Acme Payroll",
      siteUrl: "https://acme.test",
      cmsType: "manual",
      config: withDefaults({ gsc: { property: "sc-domain:acme.test", clientEmail: "" }, analytics: { provider: "ga4", ga4PropertyId: "123", ga4ConversionEvent: "" } }),
    })
    .returning({ id: schema.sites.id });
  await db
    .insert(schema.sites)
    .values({ ownerId: alice, name: "Beta Shop", siteUrl: "https://beta.test", cmsType: "manual", config: withDefaults({}) })
    .returning({ id: schema.sites.id });

  // Search Console for Acme: 14 days. Last 7 days: 100 clicks and 1,000 impressions a day. The 7 days before: 50 and 2,000.
  const gsc = [];
  for (let i = 0; i < 14; i++) {
    const date = new Date(Date.UTC(2026, 9, 12 + i)).toISOString().slice(0, 10);
    const cur = i >= 7;
    gsc.push({ siteId: acme.id, date, page: "", clicks: cur ? 100 : 50, impressions: cur ? 1000 : 2000, ctr: 0.05, position: 8 });
  }
  await db.insert(schema.gscDaily).values(gsc);
  await db.insert(schema.pages).values([
    { siteId: acme.id, url: "https://acme.test/", path: "/", pageviews: 100, conversions: 3 },
    { siteId: acme.id, url: "https://acme.test/pricing", path: "/pricing", pageviews: 50, conversions: 2 },
  ]);

  // Prompts: six active with a demand, one inactive with a higher one (not shown).
  await db.insert(schema.aiPrompts).values([
    ...[100, 200, 300, 400, 500, 600].map((demand, i) => ({
      siteId: acme.id,
      prompt: `Best payroll software option ${i + 1}`,
      demand,
      demandSource: "Google monthly searches",
    })),
    { siteId: acme.id, prompt: "Inactive prompt", demand: 900, demandSource: "Google monthly searches", active: false },
  ]);

  // Board: #3 needs a human, #4 is ready (manual site, so the owner publishes it), #5 and #6 are next, #7 went live 2 days ago.
  const tk = (number: number, status: string, extra: Record<string, unknown> = {}) => ({
    siteId: acme.id,
    number,
    type: "new_content" as const,
    source: "research" as const,
    title: `Article ${number}`,
    keyword: `keyword ${number}`,
    status: status as "todo",
    ...extra,
  });
  const inserted = await db
    .insert(schema.tickets)
    .values([
      tk(3, "needs_human"),
      tk(4, "ready"),
      tk(5, "todo", { priority: 1, score: 9 }),
      tk(6, "todo", { priority: 2, score: 5 }),
      tk(7, "published", { completedAt: new Date(now.getTime() - 2 * 86_400_000) }),
    ])
    .returning({ id: schema.tickets.id, number: schema.tickets.number });
  const ticketId = (n: number) => inserted.find((t) => t.number === n)!.id;
  await db.insert(schema.reviewNotes).values([
    { siteId: acme.id, ticketId: ticketId(5), authorName: "Sam", body: "Add a pricing table", status: "open" },
    { siteId: acme.id, ticketId: ticketId(5), authorName: "Sam", body: "Check the intro", status: "open" },
  ]);

  // 1. Sending is off (mode off): nothing is queued.
  assert.equal(await enqueueDigests(db, now), 0, "off queues nothing");

  // 2. Log mode. Before Monday 08:00 nothing is due. At 08:00: alice and bob (weekly) and dan (daily). Carol turned it off.
  process.env.LIFECYCLE_EMAIL_MODE = "log";
  assert.equal(await enqueueDigests(db, MON_0700), 0, "nothing before the send time");
  const queued = await enqueueDigests(db, now);
  assert.equal(queued, 3, "alice, bob and dan get this period's digest");
  assert.equal(await enqueueDigests(db, now), 0, "a second run adds nothing (one per period)");
  const rowOf = async (userId: string) => {
    const [r] = await db.select().from(schema.emailSends).where(eq(schema.emailSends.userId, userId));
    return r;
  };
  const aliceRow = await rowOf(alice);
  assert.equal(aliceRow.kind, "digest");
  assert.equal(aliceRow.step, "digest-2026-W44");
  assert.equal(await rowOf(carol), undefined, "carol turned the digest off");
  assert.equal((await db.select().from(schema.emailSends).where(eq(schema.emailSends.userId, dan)))[0].step, "digest-2026-10-26");

  // 3. Send. The log transport prints each email, so mute the console for the run.
  const log = console.log;
  console.log = () => {};
  try {
    await sendDueLifecycleEmails(db, now);
  } finally {
    console.log = log;
  }
  const sent = await db.select().from(schema.emailSends).where(and(eq(schema.emailSends.kind, "digest"), eq(schema.emailSends.status, "sent")));
  assert.equal(sent.length, 3, "three digests sent");
  assert.ok(sent.every((r) => r.transport === "log" && r.subject.length > 0));

  // 4. The content of alice's digest: numbers only where the app has them, and says so where it does not.
  const data = await buildDigestData(db, alice, now);
  const acmeData = data.sites.find((s) => s.name === "Acme Payroll")!;
  assert.equal(acmeData.clicks?.value, 700);
  assert.equal(acmeData.clicks?.previous, 350);
  assert.equal(Math.round((acmeData.clicks?.changePct ?? 0) * 100), 100);
  assert.equal(Math.round((acmeData.impressions?.changePct ?? 0) * 100), -50);
  assert.equal(acmeData.board.needsHuman, 1);
  assert.equal(acmeData.board.ready, 1);
  assert.equal(acmeData.board.toDo, 2);
  assert.equal(acmeData.publishedThisWeek, 1);
  assert.deepEqual(acmeData.nextUp.map((t) => t.number), [5, 6], "highest priority first");
  assert.equal(acmeData.analytics?.conversions, 5);
  assert.equal(acmeData.analytics?.pageviews, 150);

  const betaData = data.sites.find((s) => s.name === "Beta Shop")!;
  assert.equal(betaData.searchConnected, false, "beta has no Search Console");
  assert.equal(betaData.clicks, null);
  assert.equal(betaData.analytics, null, "no analytics data is not invented");

  assert.deepEqual(data.prompts.map((p) => p.demand), [600, 500, 400, 300, 200], "top five active prompts by demand");
  const actionTitles = data.actions.map((a) => `${a.title} | ${a.reason}`);
  assert.ok(actionTitles.some((t) => t.startsWith("#3") && t.includes("could not finish")), "needs_human is an action");
  assert.ok(actionTitles.some((t) => t.startsWith("#4") && t.includes("Publish it on your site")), "ready on a manual site is an action");
  assert.ok(actionTitles.some((t) => t.startsWith("#5") && t.includes("2 open review notes")), "open review notes are an action");
  assert.ok(actionTitles.some((t) => t.includes("waiting for approval")), "social drafts are an action");

  const { html = "", text, subject } = renderDigest(data, { to: "alice@example.com", token: aliceRow.token, frequency: "weekly" });
  assert.ok(text.includes("Clicks from Google, last 7 days to 2026-10-25: 700 (up 100% on the week before)."), "week-over-week clicks");
  assert.ok(text.includes("Impressions in Google, last 7 days: 7,000 (down 50% on the week before)."), "week-over-week impressions");
  assert.ok(text.includes("Search Console is not connected"), "beta says it is not connected");
  assert.ok(text.includes("Stop these emails:"), "digest has an unsubscribe link");
  assert.ok(!text.includes("Inactive prompt"));
  assert.ok(subject.includes("2 items need you") || subject.includes("need you"), "subject names the items that need the owner");
  assert.ok(html.includes("<html"));

  // A week with no data for a site: say so instead of printing zeros.
  const bobData = await buildDigestData(db, bob, now);
  const bobText = renderDigest(bobData, { to: "bob@example.com", token: (await rowOf(bob)).token, frequency: "weekly" }).text;
  assert.ok(bobText.includes("You have no sites yet"));

  // Write the preview for alice so it can be looked at in a browser.
  mkdirSync(dirname(PREVIEW), { recursive: true });
  writeFileSync(PREVIEW, html, "utf8");
  console.log(`Preview written to ${PREVIEW}`);

  // 5. Tracking: the open pixel and a signed click link are recorded against the send.
  await openPixel(new Request("http://localhost/api/mail/open"), { params: Promise.resolve({ token: aliceRow.token }) });
  const clickUrl = trackedLink(aliceRow.token, "/sites");
  const clickRes = await clickGet(new Request(clickUrl), { params: Promise.resolve({ token: aliceRow.token }) });
  assert.equal(clickRes.status, 302, "a signed link redirects");
  const stats1 = await digestStats(db);
  assert.equal(stats1.totals.sent, 3);
  assert.equal(stats1.totals.opened, 1);
  assert.equal(stats1.totals.clicked, 1);

  // 6. Unsubscribe from the digest turns off the digest only.
  const unsub = await unsubGet(new Request("http://localhost/api/mail/unsubscribe"), { params: Promise.resolve({ token: aliceRow.token }) });
  assert.equal(unsub.status, 200);
  const [aliceAfter] = await db.select({ n: schema.users.notifications }).from(schema.users).where(eq(schema.users.id, alice));
  assert.equal(aliceAfter.n.digest, false, "digest is off");
  assert.equal(aliceAfter.n.tips, undefined, "tips are untouched");

  // 7. Next Monday: alice is not queued (she turned it off), bob and dan are, once each.
  assert.equal(await enqueueDigests(db, NEXT_MON_0800), 2, "bob (weekly) and dan (daily) only");
  assert.equal(await enqueueDigests(db, new Date("2026-11-02T20:00:00Z")), 0, "no repeat later the same week");
  await sendDueLifecycleEmails(db, NEXT_MON_0800);

  // 8. Admin numbers.
  const stats = await digestStats(db);
  assert.equal(stats.totals.sent, 5);
  assert.equal(stats.totals.accounts, 3, "alice, bob and dan got one");
  assert.equal(stats.totals.clicked, 1);
  assert.equal(stats.recent.length, 5);

  console.log("\nAll digest checks passed.");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
