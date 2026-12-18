// Tests platform-level AI settings: set once by an admin, used by every site, never copied into a site. Run: npm run test:platform-ai
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { getDb, schema } from "../src/db";
import { applyPlatformAi, loadPlatformAi, savePlatformAi } from "../src/lib/platform-ai";
import { decryptSecrets, encryptSecrets } from "../src/lib/crypto";
import { defaultSiteConfig } from "../src/lib/site-config";

async function main() {
  process.env.PGLITE_DIR = "memory://";
  const db = await getDb();
  const [user] = await db.insert(schema.users).values({ email: `plat-${Date.now()}@agenticseo.test`, passwordHash: "x" }).returning();
  const sites = [];
  for (const name of ["First", "Second"]) {
    const [s] = await db
      .insert(schema.sites)
      .values({
        ownerId: user.id,
        name,
        siteUrl: `https://${name.toLowerCase()}.example.test`,
        cmsType: "manual",
        config: defaultSiteConfig(),
        secrets: encryptSecrets({ llmApiKey: "site-old-key" }),
      })
      .returning();
    sites.push(s);
  }

  // 1. Before an admin sets the platform AI, sites get no AI key (tenants cannot add one).
  assert.equal(await loadPlatformAi(db), null);
  const [before] = await db.select().from(schema.sites).where(eq(schema.sites.id, sites[0].id));
  assert.equal(decryptSecrets(applyPlatformAi(before, null).secrets).llmApiKey, undefined);

  // 2. The admin saves the platform settings once.
  await savePlatformAi(db, {
    llm: { provider: "anthropic", model: "claude-opus-5-5", baseUrl: "", taskModels: { writer: "claude-haiku-5-5" } },
    keys: { llmApiKey: "platform-key", openaiKey: "sk-platform", geminiKey: "gem-platform" },
    models: { chatgpt: "gpt-platform", gemini: "gemini-platform" },
  });
  const ai = await loadPlatformAi(db);
  assert.ok(ai);
  assert.equal(ai.keys.llmApiKey, "platform-key");

  // 3. Every site uses the platform settings, and the site's own old key is replaced.
  for (const s of sites) {
    const [row] = await db.select().from(schema.sites).where(eq(schema.sites.id, s.id));
    const applied = applyPlatformAi(row, ai);
    assert.equal(decryptSecrets(applied.secrets).llmApiKey, "platform-key");
    assert.equal(decryptSecrets(applied.secrets).openaiKey, "sk-platform");
    assert.equal(applied.config.llm.taskModels.writer, "claude-haiku-5-5");
    assert.equal(applied.config.aiVisibility.chatgptModel, "gpt-platform");
    assert.equal(applied.config.aiVisibility.geminiModel, "gemini-platform");
  }

  // 4. The stored sites are unchanged: the platform keys are not copied into them.
  const stored = await db.select().from(schema.sites).where(eq(schema.sites.ownerId, user.id));
  for (const row of stored) {
    const secrets = decryptSecrets(row.secrets);
    assert.equal(secrets.llmApiKey, "site-old-key", "site keeps its stored key, nothing copied from the platform");
    assert.equal(secrets.openaiKey, undefined);
  }

  // 5. Saving again replaces the platform settings.
  await savePlatformAi(db, { llm: ai.llm, keys: { llmApiKey: "platform-key-2" }, models: ai.models });
  assert.equal((await loadPlatformAi(db))?.keys.llmApiKey, "platform-key-2");

  console.log("PLATFORM AI PASS: set once by admin, used by every site, not copied into sites, saved again replaces");
  process.exit(0);
}

main().catch((e) => {
  console.error("PLATFORM AI FAIL:", e);
  process.exit(1);
});
