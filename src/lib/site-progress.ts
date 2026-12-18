import { googleCredential } from "@/lib/integrations/google-credential";
import "server-only";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { decryptSecrets } from "@/lib/crypto";
import { SCREENSHOT_PROVIDERS, withDefaults } from "@/lib/site-config";
import { screenshotsAvailable } from "@/lib/integrations/screenshots";
import { resolveSerpProvider } from "@/lib/integrations/serp";
import { buildProgress } from "@/lib/gamification";

/** The set-up checklist for a site and its badge progress. Shared by the Home page and the header badge. */
export const loadSiteProgress = cache(async (siteId: string) => {
  const db = await getDb();
  const [site] = await db.select().from(schema.sites).where(eq(schema.sites.id, siteId)).limit(1);
  if (!site) return null;
  const config = withDefaults(site.config);
  const secrets = decryptSecrets(site.secrets);

  const setup = [
    // Onboarding asks for the description and saves it, so that alone completes this step. Product facts are a separate, optional step below.
    { label: "Business profile", ok: Boolean(config.business.description?.trim()), href: "settings/business", need: true },
    { label: "Buttons that send readers to you", ok: config.ctas.length > 0, href: "settings/conversions", need: true },
    { label: "Connect Google Search Console", ok: Boolean(googleCredential(secrets) && config.gsc.property), href: "settings/integrations", need: true },
    {
      label: `Keyword sources: ${[config.keywords.autocomplete && "Autocomplete", config.keywords.bing && secrets.bingApiKey && "Bing", config.keywords.dataforseo && secrets.dataforseoLogin && "DataForSEO"].filter(Boolean).join(", ") || "Search Console only"}`,
      ok: config.keywords.autocomplete || Boolean(config.keywords.bing && secrets.bingApiKey) || Boolean(config.keywords.dataforseo && secrets.dataforseoLogin),
      href: "settings/integrations",
      need: false,
    },
    { label: "Approved product facts (prices, limits, features)", ok: Boolean(config.business.productFacts?.trim()), href: "settings/business", need: false },
    { label: `Search results for outlines: ${resolveSerpProvider(config, secrets) ?? "none"}`, ok: Boolean(resolveSerpProvider(config, secrets)), href: "settings/services", need: false },
    {
      label: `Screenshots: ${SCREENSHOT_PROVIDERS.find((p) => p.id === config.screenshots.provider)?.label ?? "built-in"}`,
      ok: screenshotsAvailable(config, secrets),
      href: "settings/services",
      need: false,
    },
    {
      label: `Analytics (conversions): ${config.analytics.provider === "ga4" ? "Google Analytics 4" : config.analytics.provider === "posthog" ? "PostHog" : "none"}`,
      ok:
        config.analytics.provider === "ga4"
          ? Boolean(googleCredential(secrets) && config.analytics.ga4PropertyId)
          : config.analytics.provider === "posthog"
            ? Boolean(secrets.posthogApiKey && config.posthog.conversionEvent)
            : false,
      href: "settings/integrations",
      need: false,
    },
  ];
  const required = setup.filter((s) => s.need);
  const doneCount = required.filter((s) => s.ok).length;

  const tickets = await db
    .select({ status: schema.tickets.status, completedAt: schema.tickets.completedAt })
    .from(schema.tickets)
    .where(eq(schema.tickets.siteId, siteId));
  const progress = buildProgress({
    tickets,
    setupRequiredDone: doneCount,
    setupRequiredTotal: required.length,
    setupAllDone: setup.every((s) => s.ok),
  });

  return { setup, required, doneCount, progress };
});
