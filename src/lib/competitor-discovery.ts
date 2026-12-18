import "server-only";
import { z } from "zod";
import type { Llm } from "@/lib/llm";
import { fetchPageText } from "@/lib/integrations/sitemap";

export type CompetitorCandidate = { name: string; url: string; domain: string; description: string };

const CandidatesSchema = z.object({ competitors: z.array(z.object({ name: z.string(), url: z.string() })).default([]) });

const hostOf = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
};

/** Reads a competitor's home page for its name and description. Returns null when the page cannot be opened. */
export async function describeCompetitor(rawUrl: string, fallbackName = ""): Promise<CompetitorCandidate | null> {
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(url.protocol) || !url.hostname.includes(".")) return null;
  const page = await fetchPageText(url.origin + "/", 1500).catch(() => null);
  if (!page) return null;
  const domain = hostOf(url.href);
  const firstTitle = page.title.split(/[|\-–:]/)[0].trim();
  // A long page title is a slogan, not a brand. Use the domain name then, for example otterly.ai gives Otterly.
  const label = domain.split(".")[0];
  const name = fallbackName.trim() || (firstTitle && firstTitle.split(/\s+/).length <= 3 ? firstTitle.slice(0, 40) : label.charAt(0).toUpperCase() + label.slice(1));
  const description = (page.metaDescription || page.text.replace(/\s+/g, " ").slice(0, 200)).slice(0, 220);
  return { name, url: url.origin + "/", domain, description };
}

/**
 * Asks the AI for the brands that compete with this business, then keeps only those whose website opens.
 * The description comes from the competitor's own page, so a made-up brand drops out.
 */
export async function discoverCompetitors(llm: Llm, input: { siteUrl: string; description: string; audience: string; products: string; known?: string }): Promise<CompetitorCandidate[]> {
  const own = hostOf(input.siteUrl);
  const ask = () => llm.json(
    {
      system: "You research markets. Name only real, well-known products with a working website. Never invent a brand or a URL.",
      prompt: `Business website: ${input.siteUrl}
What it does: ${input.description}
Who buys it: ${input.audience}
Products: ${input.products}
Competitors the user already listed: ${input.known || "none"}

List 12 direct competitors, the products a buyer would compare this one with. Use each brand's main website home page.
Return JSON: {"competitors": [{"name": "Brand", "url": "https://brand.com"}]}`,
      maxTokens: 1500,
      effort: "low",
    },
    CandidatesSchema,
  );
  // The AI service is sometimes busy for a moment. Try once more before giving up.
  const result = await ask().catch(async () => {
    await new Promise((r) => setTimeout(r, 2500));
    return ask();
  });
  const seen = new Set<string>([own]);
  const unique = result.competitors.filter((c) => {
    const d = hostOf(/^https?:\/\//i.test(c.url) ? c.url : `https://${c.url}`);
    if (!d || seen.has(d)) return false;
    seen.add(d);
    return true;
  });
  const checked = await Promise.all(unique.slice(0, 14).map((c) => describeCompetitor(c.url, c.name)));
  return checked.filter((c): c is CompetitorCandidate => !!c && c.domain !== own).slice(0, 10);
}
