import { eq } from "drizzle-orm";

// The QA gate applies the automatic fixes, saves the fixed text to the draft, and says so in the report.
// No network: page fetches are stubbed, and the AI editor is a fake (it is only called when code checks pass).
process.env.PGLITE_DIR = "memory://";

jest.mock("@/lib/integrations/sitemap", () => ({
  ...jest.requireActual("@/lib/integrations/sitemap"),
  fetchPageText: async () => null,
}));

async function setup(bodyMarkdown: string, title: string) {
  const { getDb, schema } = await import("@/db");
  const { buildContext } = await import("@/lib/agents/context");
  const { defaultSiteConfig } = await import("@/lib/site-config");
  const { encryptSecrets } = await import("@/lib/crypto");
  const db = await getDb();
  const [user] = await db.insert(schema.users).values({ email: `qa-${Math.random()}@agenticseo.test`, passwordHash: "x" }).returning();
  const [site] = await db
    .insert(schema.sites)
    .values({ ownerId: user.id, name: "Acme", siteUrl: "https://acme.test", cmsType: "manual", config: defaultSiteConfig(), secrets: encryptSecrets({ llmApiKey: "fake" }) })
    .returning();
  const [ticket] = await db
    .insert(schema.tickets)
    .values({ siteId: site.id, number: 1, type: "new_content", source: "manual", status: "qa", title: "Payroll guide", keyword: "payroll software for small business" })
    .returning();
  const [article] = await db
    .insert(schema.articles)
    .values({ siteId: site.id, ticketId: ticket.id, version: 1, title, slug: "payroll", bodyMarkdown, metaTitle: "Payroll software", metaDescription: "Payroll software for small business." })
    .returning();
  const ctx = buildContext(db, site, () => {}, { jobType: "qa" });
  // The AI editor now always runs. A fake review with no critical fails and high scores keeps these tests about code fixes.
  const scores = { intent: 5, structure: 5, voice: 4, seo: 4, accuracy: 5, sources: 4, assets: 4, readiness: 5 };
  ctx.llm = () => ({
    label: "fake/model",
    batchJson() {
      throw new Error("not used");
    },
    async text() {
      throw new Error("not used");
    },
    async json<T>(_req: unknown, s: { parse: (v: unknown) => T }) {
      return s.parse({ areaScores: scores, criticalFails: [], requiredFixes: [], optionalImprovements: [], manualFollowUps: [], summary: "Fake review." });
    },
  }) as never;
  return { db, schema, ctx, ticket, article, runQa: (await import("@/lib/agents/qa")).runQa };
}

describe("QA gate with automatic fixes", () => {
  const dirty = [
    "## TL;DR",
    "Payroll software for small business is simple — you add staff once.",
    "",
    "# Extra heading",
    "",
    "Read [pricing](https://www.acme.test/pricing) before you start.",
  ].join("\n");

  it("saves the fixed text to the draft and lists the fixes in the report", async () => {
    const s = await setup(dirty, "Payroll Software for Small Business");
    const report = await s.runQa(s.ctx, s.ticket, s.article);

    const [saved] = await s.db.select().from(s.schema.articles).where(eq(s.schema.articles.id, s.article.id));
    expect(saved.bodyMarkdown).not.toMatch(/—/);
    expect(saved.bodyMarkdown).not.toMatch(/^# /m);
    expect(saved.bodyMarkdown).toContain("https://acme.test/pricing");
    expect(saved.version).toBe(1);

    expect(report.summary).toMatch(/^Automatic fixes applied to this draft:/);
    expect(report.summary).toMatch(/Replaced em and en dashes/);
    const checks = report.checks as { id: string; passed: boolean }[];
    expect(checks.find((c) => c.id === "em_dash")!.passed).toBe(true);
    expect(checks.find((c) => c.id === "no_h1")!.passed).toBe(true);
  });

  it("leaves a clean draft untouched and adds no automatic-fix note", async () => {
    const clean = "## TL;DR\n\nPayroll is simple. You add staff once.\n\n## Steps\n\nSet pay. Run it.\n\n## More\n\nCheck the totals.";
    const s = await setup(clean, "Payroll Software for Small Business");
    const report = await s.runQa(s.ctx, s.ticket, s.article);

    const [saved] = await s.db.select().from(s.schema.articles).where(eq(s.schema.articles.id, s.article.id));
    expect(saved.bodyMarkdown).toBe(clean);
    expect(report.summary).not.toMatch(/Automatic fixes applied/);
  });
});
