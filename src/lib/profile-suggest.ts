import "server-only";
import { z } from "zod";
import type { Llm } from "@/lib/llm";
import type { SiteScan } from "@/lib/integrations/site-scan";
import type { SiteConfig } from "@/lib/site-config";

/** Models sometimes return a list or null for a text field. Accept both instead of failing the whole read. */
const text = z.preprocess((v) => (Array.isArray(v) ? v.join("\n") : (v ?? "")), z.string());

export const SuggestionSchema = z.object({
  business: z.object({
    description: text,
    audience: text,
    products: text,
    productFacts: text,
    prohibitedClaims: text,
    voice: text,
    bannedPhrases: text,
    competitors: text,
    seedTopics: text,
    avoidTopics: text,
    docPages: text,
  }),
  ctas: z.array(z.object({ label: z.string(), url: z.string() })).default([]),
  conversionUrls: z.array(z.string()).default([]),
  market: z.object({ locationName: z.string().default(""), languageCode: z.string().default("") }).default({ locationName: "", languageCode: "" }),
});

/** The business fields the onboarding step shows. */
const CORE_FIELDS = ["description", "audience", "products", "productFacts", "seedTopics"];

/**
 * Reads the scanned pages and asks the AI to fill the business profile.
 * `existing` is what the user already wrote: the AI keeps those facts and improves on them.
 * Only links that really are on the site are kept (CTAs and conversion pages).
 */
export async function suggestFromScan(llm: Llm, scan: SiteScan, existing: Partial<SiteConfig["business"]>) {
  const prompt = [
    `Website: ${scan.url}\nTitle: ${scan.title}\nMeta description: ${scan.metaDescription}\nHTML lang: ${scan.htmlLang || "unknown"}`,
    ...scan.pages.map((p) => `# Page: ${p.url}\n${p.title}\n\n${p.text}`),
    `# Links on the home page (text | URL)\n${scan.links.map((l) => `${l.text || "(no text)"} | ${l.href}`).join("\n")}`,
    `# What the user already wrote (improve on it, keep their facts)\n${JSON.stringify(existing)}`,
    `Fill the settings of an SEO content agent for this business. Use only what the pages say. Do not invent prices, numbers, features, customers or awards.
Return JSON:
{"business": {
  "description": "2-4 plain sentences: what the business does and for whom",
  "audience": "who buys: roles, company size, industry, their main problems",
  "products": "one line per product or service",
  "productFacts": "one fact per line, ONLY facts stated on the pages (pricing, free plan/trial wording, features, platforms, integrations, compliance). Empty if none",
  "prohibitedClaims": "claims the writer must not make, given this business (for example guarantees, legal or tax promises, 'best' or 'cheapest' claims)",
  "voice": "brand voice in 1-3 short sentences, based on how the site is written",
  "bannedPhrases": "${existing.bannedPhrases ? "the user's list, plus any extra generic AI phrases, comma separated" : "generic AI phrases to ban, comma separated"}",
  "competitors": "competitors, one per line as 'Name - URL'. Include EVERY competitor named on the site's own alternatives, compare or vs pages (do not stop at a few), plus the user's existing list, plus other well-known real ones in this market. Use each brand's main website; never invent a URL",
  "seedTopics": "10-20 search topics the ideal customers type, comma separated",
  "avoidTopics": "topics that would attract the wrong readers, comma separated",
  "docPages": "absolute URLs from the link list of the pricing, privacy, security, data handling, terms and help pages, one per line"
},
"ctas": [{"label": "short button text", "url": "absolute URL from the link list"}],
"conversionUrls": ["absolute URLs of pricing, signup, demo, contact pages from the link list"],
"market": {"locationName": "main country as a DataForSEO location name, e.g. United States, India", "languageCode": "e.g. en"}}`,
  ].join("\n\n");

  const ask = (extra: string) =>
    llm.json(
      {
        system: "You set up an SEO content system for a business from its own website. Plain, simple English. Be accurate; never invent facts.",
        prompt: extra ? `${prompt}\n\n${extra}` : prompt,
        maxTokens: 10000,
        effort: "low",
      },
      SuggestionSchema,
    );
  const filledCore = (r: { business: Record<string, string> }) => CORE_FIELDS.filter((k) => r.business[k]?.trim()).length;
  let result = await ask("");
  // A thin answer (most core fields empty) is usually a model slip, not a thin website. Ask once more, and keep the fuller one.
  if (filledCore(result) < CORE_FIELDS.length - 1) {
    const again = await ask(`Your last answer left too many of these empty: ${CORE_FIELDS.join(", ")}. Fill every one the pages support, and leave one empty only when the pages say nothing about it.`).catch(() => null);
    if (again && filledCore(again) > filledCore(result)) result = again;
  }
  const linkSet = new Set(scan.links.map((l) => l.href.replace(/\/+$/, "")));
  const known = (u: string) => linkSet.has(u.replace(/\/+$/, ""));
  return {
    ...result,
    // Only keep URLs that really are on the site.
    ctas: result.ctas.filter((c) => known(c.url)),
    conversionUrls: result.conversionUrls.filter(known),
    pagesRead: scan.pages.map((p) => p.url),
  };
}
