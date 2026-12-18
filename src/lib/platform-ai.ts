import "server-only";
import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { schema } from "@/db";
import type { Site } from "@/db/schema";
import { decryptSecrets, encryptSecrets } from "./crypto";
import { defaultSiteConfig, withDefaults, type SiteConfig, type SiteSecrets } from "./site-config";

// The AI model and keys belong to the platform. An admin sets them once (/admin/ai) and every site uses them.
// Tenants never enter AI keys, so a site's own AI fields are always replaced by these.

const ROW_ID = "default";

export type PlatformAi = {
  llm: SiteConfig["llm"];
  keys: { llmApiKey?: string; openaiKey?: string; geminiKey?: string };
  /** Models for the ChatGPT and Gemini prompt checks. */
  models: { chatgpt: string; gemini: string };
};

/** The platform's AI settings, or null when an admin has not set them yet. */
export async function loadPlatformAi(db: Db): Promise<PlatformAi | null> {
  const [row] = await db.select().from(schema.platformAi).where(eq(schema.platformAi.id, ROW_ID)).limit(1);
  if (!row?.aiConfig) return null;
  const s = decryptSecrets(row.aiSecrets);
  const { chatgptModel, geminiModel, ...llm } = row.aiConfig;
  const defaults = defaultSiteConfig().aiVisibility;
  return {
    llm: llm as SiteConfig["llm"],
    keys: { llmApiKey: s.llmApiKey, openaiKey: s.openaiKey, geminiKey: s.geminiKey },
    models: { chatgpt: chatgptModel || defaults.chatgptModel, gemini: geminiModel || defaults.geminiModel },
  };
}

export async function savePlatformAi(db: Db, ai: PlatformAi) {
  const secrets: SiteSecrets = { llmApiKey: ai.keys.llmApiKey, openaiKey: ai.keys.openaiKey, geminiKey: ai.keys.geminiKey };
  const values = {
    aiConfig: { ...ai.llm, chatgptModel: ai.models.chatgpt, geminiModel: ai.models.gemini },
    aiSecrets: encryptSecrets(secrets),
    updatedAt: new Date(),
  };
  await db
    .insert(schema.platformAi)
    .values({ id: ROW_ID, ...values })
    .onConflictDoUpdate({ target: schema.platformAi.id, set: values });
}

/**
 * Returns the site with the platform's AI settings in place of its own. Nothing is written.
 * Code that saves site settings must use the stored site, not this copy (see requireSite).
 */
export function applyPlatformAi(site: Site, ai: PlatformAi | null): Site {
  const defaults = defaultSiteConfig();
  const current: PlatformAi = ai ?? { llm: defaults.llm, keys: {}, models: { chatgpt: defaults.aiVisibility.chatgptModel, gemini: defaults.aiVisibility.geminiModel } };
  const secrets: SiteSecrets = { ...decryptSecrets(site.secrets), llmApiKey: current.keys.llmApiKey, openaiKey: current.keys.openaiKey, geminiKey: current.keys.geminiKey };
  const config = withDefaults(site.config);
  return {
    ...site,
    config: { ...config, llm: current.llm, aiVisibility: { ...config.aiVisibility, chatgptModel: current.models.chatgpt, geminiModel: current.models.gemini } },
    secrets: encryptSecrets(secrets),
  };
}
