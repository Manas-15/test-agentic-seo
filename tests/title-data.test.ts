import { targetPageTraffic } from "@/lib/agents/content-context";

// Which pages count as having search data for the title rule.
process.env.PGLITE_DIR = "memory://";

describe("targetPageTraffic", () => {
  const url = "https://acme.test/blog/geo";
  let db: any, schema: any, ctxWith: (siteId: string) => any, ownerId: string;
  let siteA: string, siteB: string;

  beforeAll(async () => {
    const dbMod = await import("@/db");
    db = await dbMod.getDb();
    schema = dbMod.schema;
    const { buildContext } = await import("@/lib/agents/context");
    const { defaultSiteConfig } = await import("@/lib/site-config");
    const { encryptSecrets } = await import("@/lib/crypto");
    const [user] = await db.insert(schema.users).values({ email: `title-${Date.now()}@agenticseo.test`, passwordHash: "x" }).returning();
    ownerId = user.id;
    const mk = async (name: string) =>
      (await db.insert(schema.sites).values({ ownerId, name, siteUrl: "https://acme.test", cmsType: "manual", config: defaultSiteConfig(), secrets: encryptSecrets({}) }).returning())[0];
    const a = await mk("A");
    const b = await mk("B");
    siteA = a.id;
    siteB = b.id;
    ctxWith = (siteId: string) => buildContext(db, siteId === siteA ? a : b, () => {}, { jobType: "qa" });

    // Site A: the sitemap created a pages row with 0 clicks, and Search Console has rows for the page with 12 clicks.
    await db.insert(schema.pages).values({ siteId: siteA, url, path: "/blog/geo", clicks: 12, impressions: 300 });
    await db.insert(schema.gscDaily).values({ siteId: siteA, date: "2026-11-01", page: url, clicks: 12, impressions: 300, ctr: 0.04, position: 6 });
    // Site B: only the sitemap row, no Search Console rows.
    await db.insert(schema.pages).values({ siteId: siteB, url, path: "/blog/geo", clicks: 0 });
  });

  const ticket = (siteId: string) => ({ siteId, targetUrl: url }) as any;

  it("returns the page's clicks and impressions when Search Console has data for it", async () => {
    expect(await targetPageTraffic(ctxWith(siteA), ticket(siteA))).toEqual({ clicks: 12, impressions: 300 });
  });

  it("returns null when only the sitemap row exists (no Search Console data)", async () => {
    expect(await targetPageTraffic(ctxWith(siteB), ticket(siteB))).toBeNull();
  });

  it("returns null for a ticket with no target URL", async () => {
    expect(await targetPageTraffic(ctxWith(siteA), { siteId: siteA, targetUrl: null } as any)).toBeNull();
  });
});
