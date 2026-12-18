import { eq } from "drizzle-orm";

// Removing X: queued X jobs are cancelled and X credentials are cleared, on an in-memory database.
process.env.PGLITE_DIR = "memory://";
process.env.APP_SECRET = "test-secret-x-cleanup";

async function loadMods() {
  const { getDb, schema } = await import("@/db");
  return {
    db: await getDb(),
    schema,
    withDefaults: (await import("@/lib/site-config")).withDefaults,
    encryptSecrets: (await import("@/lib/crypto")).encryptSecrets,
    decryptSecrets: (await import("@/lib/crypto")).decryptSecrets,
    removeXLeftovers: (await import("@/lib/jobs/x-cleanup")).removeXLeftovers,
  };
}

describe("X removal cleanup", () => {
  let m: Awaited<ReturnType<typeof loadMods>>;
  let siteId: string;

  beforeAll(async () => {
    m = await loadMods();
    const [u] = await m.db
      .insert(m.schema.users)
      .values({ email: "x-cleanup@example.com", name: "x", passwordHash: "x", notifications: {} })
      .returning({ id: m.schema.users.id });
    const [s] = await m.db
      .insert(m.schema.sites)
      .values({
        ownerId: u.id,
        name: "Old X Co",
        siteUrl: "https://oldx.test",
        cmsType: "manual",
        config: m.withDefaults({}),
        secrets: m.encryptSecrets({
          llmApiKey: "keep-me",
          xClientId: "cid",
          xClientSecret: "csecret",
          xAuth: { accessToken: "a", refreshToken: "r", expiresAt: 1, userId: "1", username: "old" },
        } as never),
      })
      .returning({ id: m.schema.sites.id });
    siteId = s.id;
    await m.db.insert(m.schema.jobs).values([
      { siteId, type: "distribute" as never, status: "queued", payload: {} },
      { siteId, type: "research", status: "queued", payload: {} },
    ]);
  });

  it("cancels queued X jobs and leaves other jobs alone", async () => {
    const result = await m.removeXLeftovers(m.db);
    expect(result.cancelledJobs).toBe(1);
    const distribute = await m.db.select().from(m.schema.jobs).where(eq(m.schema.jobs.type, "distribute" as never));
    expect(distribute[0].status).toBe("cancelled");
    const research = await m.db.select().from(m.schema.jobs).where(eq(m.schema.jobs.type, "research"));
    expect(research[0].status).toBe("queued");
  });

  it("clears the X credentials and keeps the other secrets", async () => {
    const [site] = await m.db.select({ secrets: m.schema.sites.secrets }).from(m.schema.sites).where(eq(m.schema.sites.id, siteId));
    const secrets = m.decryptSecrets(site.secrets) as Record<string, unknown>;
    expect(secrets.xAuth).toBeUndefined();
    expect(secrets.xClientId).toBeUndefined();
    expect(secrets.xClientSecret).toBeUndefined();
    expect(secrets.llmApiKey).toBe("keep-me");
  });

  it("does nothing on a second run", async () => {
    const again = await m.removeXLeftovers(m.db);
    expect(again).toEqual({ cancelledJobs: 0, sitesCleared: 0 });
  });
});
