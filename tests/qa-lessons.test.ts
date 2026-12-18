import { and, eq } from "drizzle-orm";

// Reviewer findings saved as site lessons, on an in-memory database.
process.env.PGLITE_DIR = "memory://";
process.env.APP_SECRET = "test-secret-for-qa-lessons";
process.env.APP_URL = "http://localhost:3000";

async function loadMods() {
  const { getDb, schema } = await import("@/db");
  return {
    db: await getDb(),
    schema,
    withDefaults: (await import("@/lib/site-config")).withDefaults,
    recordQaLessons: (await import("@/lib/agents/qa-lessons")).recordQaLessons,
    MAX_QA_LESSONS: (await import("@/lib/agents/qa-lessons")).MAX_QA_LESSONS,
  };
}

describe("QA lessons", () => {
  let m: Awaited<ReturnType<typeof loadMods>>;
  let siteId: string;

  beforeAll(async () => {
    m = await loadMods();
    const [u] = await m.db
      .insert(m.schema.users)
      .values({ email: "lessons@example.com", name: "lessons", passwordHash: "x", notifications: {} })
      .returning({ id: m.schema.users.id });
    const [s] = await m.db
      .insert(m.schema.sites)
      .values({ ownerId: u.id, name: "Lessons Co", siteUrl: "https://lessons.test", cmsType: "manual", config: m.withDefaults({}) })
      .returning({ id: m.schema.sites.id });
    siteId = s.id;
  });

  const activeWriting = async () =>
    m.db
      .select({ content: m.schema.learnings.content })
      .from(m.schema.learnings)
      .where(and(eq(m.schema.learnings.siteId, siteId), eq(m.schema.learnings.scope, "writing"), eq(m.schema.learnings.active, true)));

  it("saves a reviewer finding once, and ignores empty findings", async () => {
    expect(await m.recordQaLessons(m.db, siteId, ["Invented 50% visibility rule", "Invented 50% visibility rule", "   "])).toBe(1);
    expect(await m.recordQaLessons(m.db, siteId, ["Invented 50% visibility rule"])).toBe(0);
    const rows = await activeWriting();
    expect(rows).toHaveLength(1);
    expect(rows[0].content).toBe("Avoid this QA failure from a past draft: Invented 50% visibility rule");
  });

  it("keeps at most MAX_QA_LESSONS active lessons, switching off the oldest", async () => {
    const findings = Array.from({ length: m.MAX_QA_LESSONS + 5 }, (_, i) => `Finding ${i}`);
    await m.recordQaLessons(m.db, siteId, findings);
    const rows = await activeWriting();
    expect(rows).toHaveLength(m.MAX_QA_LESSONS);
  });
});
