import { and, eq } from "drizzle-orm";

// Onboarding emails end to end on an in-memory database.
process.env.PGLITE_DIR = "memory://";
process.env.APP_SECRET = "test-secret-for-lifecycle";
process.env.LIFECYCLE_EMAIL_MODE = "off";
process.env.APP_URL = "http://localhost:3000";

const DAY = 86_400_000;

type Mods = Awaited<ReturnType<typeof loadMods>>;
async function loadMods() {
  const { getDb, schema } = await import("@/db");
  return {
    db: await getDb(),
    schema,
    sendDueLifecycleEmails: (await import("@/lib/lifecycle/dispatch")).sendDueLifecycleEmails,
    enrollNewUser: (await import("@/lib/lifecycle/enroll")).enrollNewUser,
    enrollExistingFreeUsers: (await import("@/lib/lifecycle/enroll")).enrollExistingFreeUsers,
    lifecycleStats: (await import("@/lib/lifecycle/stats")).lifecycleStats,
    trackedLink: (await import("@/lib/lifecycle/render")).trackedLink,
    SEQUENCE: (await import("@/lib/lifecycle/sequence")).SEQUENCE,
    openPixel: (await import("@/app/api/mail/open/[token]/route")).GET,
    clickGet: (await import("@/app/api/mail/click/[token]/route")).GET,
    unsubGet: (await import("@/app/api/mail/unsubscribe/[token]/route")).GET,
    unsubPost: (await import("@/app/api/mail/unsubscribe/[token]/route")).POST,
  };
}

describe("onboarding emails", () => {
  let m: Mods;
  const now = new Date();
  const ago = (days: number) => new Date(now.getTime() - days * DAY);
  let fresh: string, twoDays: string, old: string, paid: string, optedOut: string, legacy: string;

  const rowsOf = (userId: string) => m.db.select().from(m.schema.emailSends).where(eq(m.schema.emailSends.userId, userId));
  const status = async (userId: string, step: string) =>
    (
      await m.db
        .select({ s: m.schema.emailSends.status })
        .from(m.schema.emailSends)
        .where(and(eq(m.schema.emailSends.userId, userId), eq(m.schema.emailSends.step, step)))
        .limit(1)
    )[0]?.s;
  const rowFor = async (userId: string, step: string) =>
    (await m.db.select().from(m.schema.emailSends).where(and(eq(m.schema.emailSends.userId, userId), eq(m.schema.emailSends.step, step))))[0];

  beforeAll(async () => {
    m = await loadMods();
    const mk = async (email: string, plan: "free" | "pro", notifications: Record<string, boolean> = {}) => {
      const [u] = await m.db
        .insert(m.schema.users)
        .values({ email, name: email.split("@")[0], passwordHash: "x", plan, notifications, createdAt: now })
        .returning({ id: m.schema.users.id });
      return u.id;
    };
    fresh = await mk("fresh@example.com", "free");
    twoDays = await mk("two-days@example.com", "free");
    old = await mk("old@example.com", "free");
    paid = await mk("paid@example.com", "pro");
    optedOut = await mk("opted-out@example.com", "free", { tips: false });
    await m.enrollNewUser(m.db, fresh, now);
    await m.enrollNewUser(m.db, twoDays, ago(2));
    await m.enrollNewUser(m.db, old, ago(10));
    await m.enrollNewUser(m.db, paid, now);
    await m.enrollNewUser(m.db, optedOut, now);
  });

  it("enrols each new account in the welcome plus 7 tips", async () => {
    expect((await rowsOf(fresh))).toHaveLength(m.SEQUENCE.length);
    expect(await rowsOf(fresh)).toHaveLength(8);
  });

  it("sends nothing while the mode is off", async () => {
    await m.sendDueLifecycleEmails(m.db, now);
    expect((await rowsOf(fresh)).filter((r) => r.status === "pending")).toHaveLength(8);
  });

  it("sends due steps in log mode and skips tips that are too late", async () => {
    process.env.LIFECYCLE_EMAIL_MODE = "log";
    const log = console.log;
    console.log = () => {};
    try {
      await m.sendDueLifecycleEmails(m.db, now);
    } finally {
      console.log = log;
    }
    expect(await status(fresh, "welcome")).toBe("sent");
    expect(await status(fresh, "tip-1")).toBe("pending");
    expect(await status(twoDays, "welcome")).toBe("sent");
    expect(await status(twoDays, "tip-1")).toBe("sent");
    expect(await status(twoDays, "tip-2")).toBe("sent");
    expect(await status(twoDays, "tip-3")).toBe("pending");
    expect(await status(old, "welcome")).toBe("sent");
    expect(await status(old, "tip-1")).toBe("skipped");
    expect(await status(old, "tip-7")).toBe("skipped");
    expect(await status(paid, "welcome")).toBe("sent");
    expect(await status(paid, "tip-1")).toBe("pending");
    expect(await status(optedOut, "welcome")).toBe("sent");
    expect(await status(optedOut, "tip-1")).toBe("pending");
  });

  it("suppresses tips for paid accounts and for accounts that opted out", async () => {
    await m.db.update(m.schema.emailSends).set({ dueAt: ago(0) }).where(and(eq(m.schema.emailSends.userId, paid), eq(m.schema.emailSends.step, "tip-1")));
    await m.db.update(m.schema.emailSends).set({ dueAt: ago(0) }).where(and(eq(m.schema.emailSends.userId, optedOut), eq(m.schema.emailSends.step, "tip-1")));
    await m.sendDueLifecycleEmails(m.db, now);
    expect(await status(paid, "tip-1")).toBe("suppressed");
    expect(await status(optedOut, "tip-1")).toBe("suppressed");
  });

  it("does not resend on a second run, and enrolling twice creates no duplicates", async () => {
    const sentCount = async () => (await m.db.select().from(m.schema.emailSends).where(eq(m.schema.emailSends.status, "sent"))).length;
    const before = await sentCount();
    await m.sendDueLifecycleEmails(m.db, now);
    expect(await sentCount()).toBe(before);
    await m.enrollNewUser(m.db, fresh, now);
    expect(await rowsOf(fresh)).toHaveLength(8);
  });

  it("records an open and a signed click, and redirects", async () => {
    const welcome = await rowFor(fresh, "welcome");
    await m.openPixel(new Request("http://localhost/x"), { params: Promise.resolve({ token: welcome.token }) });
    const link = m.trackedLink(welcome.token, "/pricing");
    const clickRes = await m.clickGet(new Request(link), { params: Promise.resolve({ token: welcome.token }) });
    expect(clickRes.status).toBe(302);
    expect(clickRes.headers.get("location")).toBe("http://localhost:3000/pricing");
  });

  it("does not record a click whose signature is forged; it redirects home", async () => {
    const welcome = await rowFor(fresh, "welcome");
    const link = m.trackedLink(welcome.token, "/pricing");
    const forged = link.replace(/u=[^&]+/, `u=${encodeURIComponent("https://evil.example/")}`);
    const forgedRes = await m.clickGet(new Request(forged), { params: Promise.resolve({ token: welcome.token }) });
    expect(forgedRes.headers.get("location")).toBe("http://localhost:3000/");
    const events = await m.db.select().from(m.schema.emailEvents).where(eq(m.schema.emailEvents.sendId, welcome.id));
    expect(events.filter((e) => e.type === "open")).toHaveLength(1);
    expect(events.filter((e) => e.type === "click")).toHaveLength(1);
  });

  it("unsubscribes from tips only; rejects a bad token; GET and POST both work", async () => {
    const twoTip1 = await rowFor(twoDays, "tip-1");
    expect((await m.unsubGet(new Request("http://localhost/x"), { params: Promise.resolve({ token: "short" }) })).status).toBe(404);
    expect((await m.unsubGet(new Request("http://localhost/x"), { params: Promise.resolve({ token: twoTip1.token }) })).status).toBe(200);
    const [u] = await m.db.select({ n: m.schema.users.notifications }).from(m.schema.users).where(eq(m.schema.users.id, twoDays));
    expect(u.n.tips).toBe(false);
    await m.db.update(m.schema.emailSends).set({ dueAt: ago(0) }).where(and(eq(m.schema.emailSends.userId, twoDays), eq(m.schema.emailSends.step, "tip-3")));
    await m.sendDueLifecycleEmails(m.db, now);
    expect(await status(twoDays, "tip-3")).toBe("suppressed");
    const post = await m.unsubPost(new Request("http://localhost/x", { method: "POST" }), { params: Promise.resolve({ token: twoTip1.token }) });
    expect(post.status).toBe(200);
  });

  it("backfills an existing free account with tips and no welcome, once", async () => {
    const [u] = await m.db
      .insert(m.schema.users)
      .values({ email: "legacy@example.com", name: "legacy", passwordHash: "x", plan: "free", notifications: {}, createdAt: now })
      .returning({ id: m.schema.users.id });
    legacy = u.id;
    expect(await m.enrollExistingFreeUsers(m.db, now)).toBe(1);
    const rows = await rowsOf(legacy);
    expect(rows).toHaveLength(7);
    expect(rows.some((r) => r.step === "welcome")).toBe(false);
    expect(await m.enrollExistingFreeUsers(m.db, now)).toBe(0);
  });

  it("shows sends, opens, clicks and open rate in the admin numbers", async () => {
    const stats = await m.lifecycleStats(m.db);
    const welcome = stats.steps.find((s) => s.key === "welcome");
    expect(welcome && welcome.sent >= 4 && welcome.opened >= 1 && welcome.clicked >= 1).toBe(true);
    expect(stats.totals.openRate).not.toBeNull();
    expect(stats.totals.openRate!).toBeGreaterThan(0);
    expect(stats.recent.length).toBeGreaterThan(0);
  });
});
