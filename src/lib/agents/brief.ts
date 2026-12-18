import "server-only";
import { fetchSerp, type SerpData } from "@/lib/integrations/serp";
import { fetchPageText } from "@/lib/integrations/sitemap";
import { BRIEF_SYSTEM } from "./prompts";
import { businessBrief, type AgentContext } from "./context";

export type Opportunity = {
  type: string;
  title: string;
  keyword: string;
  secondaryKeywords: string[];
  intent: string;
  targetUrl: string | null;
  proposedSlug: string | null;
  evidence: string;
  reason: string;
};

/** Live top results with the site's SERP service (SerpApi, Serper, Brave or DataForSEO), or null. */
export async function getSerp(ctx: AgentContext, keyword: string): Promise<SerpData | null> {
  try {
    const data = await fetchSerp(ctx.config, ctx.secrets, keyword);
    if (data) {
      ctx.log(`SERP for "${keyword}" from ${data.provider}: ${data.results.length} results`);
      ctx.track("serp", data.provider, 1, keyword);
    }
    return data;
  } catch (e) {
    ctx.log(`SERP lookup failed for "${keyword}": ${(e as Error).message}`);
    return null;
  }
}

/** Content brief skill: turns one opportunity into a brief the writer and QA agents follow. */
export async function writeBrief(ctx: AgentContext, opp: Opportunity): Promise<{ brief: string; serpData: unknown }> {
  const serpData = await getSerp(ctx, opp.keyword);
  const existing = opp.targetUrl ? await fetchPageText(opp.targetUrl, 12000) : null;
  const business = await businessBrief(ctx, ["business", "research", "writing"]);

  const prompt = [
    business,
    `# Selected opportunity`,
    JSON.stringify(opp, null, 2),
    serpData
      ? `# Live SERP top results for "${opp.keyword}"\nSERP features: ${serpData.features.join(", ") || "none"}\n${serpData.results
          .map((r) => `${r.rank}. ${r.title} | ${r.url}\n   ${r.description}`)
          .join("\n")}${
          serpData.questions.length
            ? `\n\nPeople also ask (use these for the FAQ where they fit):\n${serpData.questions.map((q) => `- ${q}`).join("\n")}`
            : ""
        }`
      : `# SERP\nNo live SERP data. Infer the likely SERP from the keyword and say so in Risks.`,
    existing
      ? `# Existing page at ${opp.targetUrl}\nTitle: ${existing.title}\n\n${existing.text}`
      : opp.targetUrl
        ? `# Existing page\n${opp.targetUrl} could not be fetched.`
        : "",
    `Write the brief now. Use the Markdown sections from your instructions. Be concrete and specific to this business.`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const brief = await ctx.llm("brief").text({ system: BRIEF_SYSTEM, prompt, maxTokens: 48000, effort: "medium" });
  return { brief: brief.trim(), serpData };
}
