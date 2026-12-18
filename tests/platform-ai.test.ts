import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { applyPlatformAi, loadPlatformAi, savePlatformAi } from "@/lib/platform-ai";
import { decryptSecrets, encryptSecrets } from "@/lib/crypto";
import { defaultSiteConfig } from "@/lib/site-config";

// Platform-level AI settings: set once by an admin, used by every site, never copied into a site.
process.env.PGLITE_DIR = "memory://";

describe("platform AI settings", () => {
  let userId: string;
  const siteIds: string[] = [];
  let ai: Awaited<ReturnType<typeof loadPlatformAi>>;

  beforeAll(async () => {
    const db = await getDb();
    const [user] = await db.insert(schema.users).values({ email: `plat-${Date.now()}@agenticseo.test`, passwordHash: "x" }).returning();
    userId = user.id;
    for (const name of ["First", "Second"]) {
      const [s] = await db
        .insert(schema.sites)
        .values({ ownerId: user.id, name, siteUrl: `https://${name.toLowerCase()}.example.test`, cmsType: "manual", config: defaultSiteConfig(), secrets: encryptSecrets({ llmApiKey: "site-old-key" }) })
        .returning();
      siteIds.push(s.id);
    }
  });

  it("gives sites no AI key before an admin sets the platform AI", async () => {
    const db = await getDb();
    expect(await loadPlatformAi(db)).toBeNull();
    const [before] = await db.select().from(schema.sites).where(eq(schema.sites.id, siteIds[0]));
    expect(decryptSecrets(applyPlatformAi(before, null).secrets).llmApiKey).toBeUndefined();
  });

  it("saves the platform settings once", async () => {
    const db = await getDb();
    await savePlatformAi(db, {
      llm: { provider: "anthropic", model: "claude-opus-5-5", baseUrl: "", taskModels: { writer: "claude-haiku-5-5" } },
      keys: { llmApiKey: "platform-key", openaiKey: "sk-platform", geminiKey: "gem-platform" },
      models: { chatgpt: "gpt-platform", gemini: "gemini-platform" },
    });
    ai = await loadPlatformAi(db);
    expect(ai).toBeTruthy();
    expect(ai!.keys.llmApiKey).toBe("platform-key");
  });

  it("applies the platform settings to every site, replacing the site's own key", async () => {
    const db = await getDb();
    for (const id of siteIds) {
      const [row] = await db.select().from(schema.sites).where(eq(schema.sites.id, id));
      const applied = applyPlatformAi(row, ai!);
      expect(decryptSecrets(applied.secrets).llmApiKey).toBe("platform-key");
      expect(decryptSecrets(applied.secrets).openaiKey).toBe("sk-platform");
      expect(applied.config.llm.taskModels.writer).toBe("claude-haiku-5-5");
      expect(applied.config.aiVisibility.chatgptModel).toBe("gpt-platform");
      expect(applied.config.aiVisibility.geminiModel).toBe("gemini-platform");
    }
  });

  it("does not copy platform keys into the stored sites", async () => {
    const db = await getDb();
    const stored = await db.select().from(schema.sites).where(eq(schema.sites.ownerId, userId));
    for (const row of stored) {
      const secrets = decryptSecrets(row.secrets);
      expect(secrets.llmApiKey).toBe("site-old-key");
      expect(secrets.openaiKey).toBeUndefined();
    }
  });

  it("replaces the platform settings when saved again", async () => {
    const db = await getDb();
    await savePlatformAi(db, { llm: ai!.llm, keys: { llmApiKey: "platform-key-2" }, models: ai!.models });
    expect((await loadPlatformAi(db))?.keys.llmApiKey).toBe("platform-key-2");
  });
});
