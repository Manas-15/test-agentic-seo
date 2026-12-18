// Tests the onboarding emails end to end on an in-memory database: enrolment, the due-date rules, the log transport,
// no double sends, tracking (open and click), unsubscribe and the admin numbers. Run: npm run test:lifecycle
import assert from "node:assert/strict";
import { and, eq } from "drizzle-orm";

process.env.PGLITE_DIR = "memory://";
process.env.APP_SECRET = "test-secret-for-lifecycle";
process.env.LIFECYCLE_EMAIL_MODE = "off";
process.env.APP_URL = "http://localhost:3000";

const DAY = 86_400_000;

async function main() {
  const { getDb, schema } = await import("../src/db");
  const { sendDueLifecycleEmails } = await import("../src/lib/lifecycle/dispatch");
  const { enrollNewUser, enrollExistingFreeUsers } = await import("../src/lib/lifecycle/enroll");
  const { lifecycleStats } = await import("../src/lib/lifecycle/stats");
  const { trackedLink } = await import("../src/lib/lifecycle/render");
  const { SEQUENCE } = await import("../src/lib/lifecycle/sequence");
  const { GET: openPixel } = await import("../src/app/api/mail/open/[token]/route");
  const { GET: clickGet } = await import("../src/app/api/mail/click/[token]/route");
  const { GET: unsubGet, POST: unsubPost } = await import("../src/app/api/mail/unsubscribe/[token]/route");

  const db = await getDb();
  const now = new Date();
  const ago = (days: number) => new Date(now.getTime() - days * DAY);

  // Accounts: a new free account, a free account from two days ago, one from ten days ago (late for every tip),
  // a per-site account and a free account that turned the tips off.
  const mk = async (email: string, plan: "free" | "pro", notifications: Record<string, boolean> = {}) => {
    const [u] = await db
      .insert(schema.users)
      .values({ email, name: email.split("@")[0], passwordHash: "x", plan, notifications, createdAt: now })
      .returning({ id: schema.users.id });
    return u.id;
  };
  const fresh = await mk("fresh@example.com", "free");
  const twoDays = await mk("two-days@example.com", "free");
  const old = await mk("old@example.com", "free");
  const paid = await mk("paid@example.com", "pro");
  const optedOut = await mk("opted-out@example.com", "free", { tips: false });

  await enrollNewUser(db, fresh, now);
  await enrollNewUser(db, twoDays, ago(2));
  await enrollNewUser(db, old, ago(10));
  await enrollNewUser(db, paid, now);
  await enrollNewUser(db, optedOut, now);

  const rowsOf = (userId: string) => db.select().from(schema.emailSends).where(eq(schema.emailSends.userId, userId));
  assert.equal((await rowsOf(fresh)).length, SEQUENCE.length, "every new account gets the welcome and the 7 tips");
  assert.equal((await rowsOf(fresh)).length, 8);

  // Mode off: nothing is sent and nothing changes.
  await sendDueLifecycleEmails(db, now);
  assert.equal((await rowsOf(fresh)).filter((r) => r.status === "pending").length, 8, "off sends nothing");

  // Mode log: due steps go out, and each one is recorded.
  process.env.LIFECYCLE_EMAIL_MODE = "log";
  console.log("\n--- first run (log transport) ---");
  await sendDueLifecycleEmails(db, now);

  const status = async (userId: string, step: string) =>
    (await db.select({ s: schema.emailSends.status }).from(schema.emailSends).where(and(eq(schema.emailSends.userId, userId), eq(schema.emailSends.step, step))).limit(1))[0]?.s;

  assert.equal(await status(fresh, "welcome"), "sent", "welcome goes out at once");
  assert.equal(await status(fresh, "tip-1"), "pending", "tip 1 waits a day");
  assert.equal(await status(twoDays, "welcome"), "sent");
  assert.equal(await status(twoDays, "tip-1"), "sent", "tip 1 was due 24 hours ago, so it is within the 36 hour window");
  assert.equal(await status(twoDays, "tip-2"), "sent", "tip 2 is due now");
  assert.equal(await status(twoDays, "tip-3"), "pending");
  assert.equal(await status(old, "welcome"), "sent");
  assert.equal(await status(old, "tip-1"), "skipped", "a tip more than 36 hours late is not sent");
  assert.equal(await status(old, "tip-7"), "skipped");
  assert.equal(await status(paid, "welcome"), "sent", "welcome always goes");
  assert.equal(await status(paid, "tip-1"), "pending", "paid accounts keep waiting, they are not sent tips");
  assert.equal(await status(optedOut, "welcome"), "sent");
  assert.equal(await status(optedOut, "tip-1"), "pending");

  // The paid account is only held when its tips are due.
  await db.update(schema.emailSends).set({ dueAt: ago(0) }).where(and(eq(schema.emailSends.userId, paid), eq(schema.emailSends.step, "tip-1")));
  await db.update(schema.emailSends).set({ dueAt: ago(0) }).where(and(eq(schema.emailSends.userId, optedOut), eq(schema.emailSends.step, "tip-1")));
  await sendDueLifecycleEmails(db, now);
  assert.equal(await status(paid, "tip-1"), "suppressed");
  assert.equal(await status(optedOut, "tip-1"), "suppressed", "opted-out accounts get no tips");

  // No double sends: a second run finds nothing new to send.
  const sentBefore = (await db.select().from(schema.emailSends).where(eq(schema.emailSends.status, "sent"))).length;
  await sendDueLifecycleEmails(db, now);
  const sentAfter = (await db.select().from(schema.emailSends).where(eq(schema.emailSends.status, "sent"))).length;
  assert.equal(sentAfter, sentBefore, "a second run sends nothing twice");

  // Enrolling again does nothing.
  await enrollNewUser(db, fresh, now);
  assert.equal((await rowsOf(fresh)).length, 8, "enrolling twice creates no duplicate steps");

  // Tracking: the open pixel records an open, a signed click records a click and redirects, a forged click does not.
  const freshWelcome = (await db.select().from(schema.emailSends).where(and(eq(schema.emailSends.userId, fresh), eq(schema.emailSends.step, "welcome"))))[0];
  await openPixel(new Request("http://localhost/x"), { params: Promise.resolve({ token: freshWelcome.token }) });
  const link = trackedLink(freshWelcome.token, "/pricing");
  const clickRes = await clickGet(new Request(link), { params: Promise.resolve({ token: freshWelcome.token }) });
  assert.equal(clickRes.status, 302);
  assert.equal(clickRes.headers.get("location"), "http://localhost:3000/pricing");
  const forged = link.replace(/u=[^&]+/, `u=${encodeURIComponent("https://evil.example/")}`);
  const forgedRes = await clickGet(new Request(forged), { params: Promise.resolve({ token: freshWelcome.token }) });
  assert.equal(forgedRes.headers.get("location"), "http://localhost:3000/", "a link with a bad signature goes home, not to the target");

  const events = await db.select().from(schema.emailEvents).where(eq(schema.emailEvents.sendId, freshWelcome.id));
  assert.equal(events.filter((e) => e.type === "open").length, 1);
  assert.equal(events.filter((e) => e.type === "click").length, 1, "only the signed click is recorded");

  // Unsubscribe: the link turns the tips off for that account, and the welcome email is not touched.
  const twoTip1 = (await db.select().from(schema.emailSends).where(and(eq(schema.emailSends.userId, twoDays), eq(schema.emailSends.step, "tip-1"))))[0];
  const bad = await unsubGet(new Request("http://localhost/x"), { params: Promise.resolve({ token: "short" }) });
  assert.equal(bad.status, 404);
  const ok = await unsubGet(new Request("http://localhost/x"), { params: Promise.resolve({ token: twoTip1.token }) });
  assert.equal(ok.status, 200);
  const [twoUser] = await db.select({ n: schema.users.notifications }).from(schema.users).where(eq(schema.users.id, twoDays));
  assert.equal(twoUser.n.tips, false, "unsubscribe sets the tips preference off");
  await db.update(schema.emailSends).set({ dueAt: ago(0) }).where(and(eq(schema.emailSends.userId, twoDays), eq(schema.emailSends.step, "tip-3")));
  await sendDueLifecycleEmails(db, now);
  assert.equal(await status(twoDays, "tip-3"), "suppressed", "an unsubscribed account gets no more tips");
  const post = await unsubPost(new Request("http://localhost/x", { method: "POST" }), { params: Promise.resolve({ token: twoTip1.token }) });
  assert.equal(post.status, 200);

  // Backfill: a free account from before the feature gets the tips, starting now, and no welcome.
  const legacy = await mk("legacy@example.com", "free");
  assert.equal(await enrollExistingFreeUsers(db, now), 1, "only the account with no sequence is enrolled");
  const legacyRows = await rowsOf(legacy);
  assert.equal(legacyRows.length, 7);
  assert.ok(!legacyRows.some((r) => r.step === "welcome"));
  assert.equal(await enrollExistingFreeUsers(db, now), 0, "running the backfill again changes nothing");

  // Admin numbers.
  const stats = await lifecycleStats(db);
  const welcome = stats.steps.find((s) => s.key === "welcome");
  assert.ok(welcome && welcome.sent >= 4 && welcome.opened >= 1 && welcome.clicked >= 1, "welcome shows sends, the open and the click");
  assert.ok(stats.totals.openRate != null && stats.totals.openRate > 0);
  assert.ok(stats.recent.length > 0);
  console.log("\nstep table:");
  console.table(stats.steps.map((s) => ({ step: s.key, sent: s.sent, opened: s.opened, clicked: s.clicked, held: s.held, failed: s.failed })));

  console.log("\nAll onboarding email checks passed.");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
