import "server-only";
import { eq } from "drizzle-orm";
import { schema } from "@/db";
import { scanSite } from "@/lib/integrations/site-scan";
import { decideFactsUpdate, factLines } from "@/lib/facts-diff";
import { withDefaults } from "@/lib/site-config";
import { livePages } from "./content-context";
import type { Llm } from "@/lib/llm";
import type { AgentContext } from "./context";

/** The facts are read from the website again at most this often per site, so a batch of articles costs one check. */
export const FACTS_REFRESH_MS = 60 * 60 * 1000;

export type FactsRefresh = {
  status: "updated" | "unchanged" | "skipped" | "failed";
  /** One plain sentence for the activity log or the settings page. */
  note: string;
  removed: string[];
  added: string[];
};

const SYSTEM =
  "You update a company's approved product facts so they match its live website. Use only what the live pages say. Never invent a price, limit, date or feature. Plain, short English.";

/**
 * Reads the live website (the pricing and documentation pages, plus the pages the site scan finds) and updates the
 * site's approved product facts from it. Used before an article is briefed or written, so the writer and QA work
 * from today's prices and limits, and from the settings page button (force).
 * It never throws: a failure is reported in the note and the article is written with the facts already saved.
 * It does nothing when the site has no approved facts yet, so a first list is still made on purpose.
 */
export async function refreshApprovedFacts(ctx: AgentContext, opts: { force?: boolean; llm?: Llm } = {}): Promise<FactsRefresh> {
  const skip = (note: string): FactsRefresh => ({ status: "skipped", note, removed: [], added: [] });
  try {
    if (!ctx.secrets.llmApiKey) return skip("No AI key is set, so the approved facts were not checked against the website.");
    // The saved copy, not the one this job started with: another job may have refreshed it a minute ago.
    const [row] = await ctx.db.select().from(schema.sites).where(eq(schema.sites.id, ctx.site.id)).limit(1);
    const config = withDefaults(row?.config ?? ctx.config);
    const before = config.business.productFacts;
    if (!before.trim()) return skip("The approved facts are empty. Use Generate from my website in Settings first.");
    const last = config.business.factsRefreshedAt ? Date.parse(config.business.factsRefreshedAt) : 0;
    if (!opts.force && last && Date.now() - last < FACTS_REFRESH_MS) {
      ctx.config.business.productFacts = before;
      return skip("The approved facts were checked against the website less than an hour ago.");
    }

    const pages = await livePages(ctx);
    const scan = await scanSite(ctx.site.siteUrl).catch(() => null);
    const all = [...pages, ...(scan?.pages ?? []).map((p) => ({ url: p.url, text: p.text.slice(0, 5000) }))];
    if (!all.length) return skip("The website could not be read, so the approved facts were left as they are.");

    const out = await (opts.llm ?? ctx.llm("qa")).text({
      system: SYSTEM,
      prompt: `# Current approved product facts\n${before}\n\n${all.map((p) => `# Live page: ${p.url}\n${p.text}`).join("\n\n")}\n\nWrite the updated approved facts, one fact per line, no bullets, no headings, no commentary. Keep every current fact that the website still supports, and every current fact about the company itself (legal name, address, certifications held or not held, what is coming soon) that the website does not contradict. Replace or remove any fact that the website contradicts (for example old plans, prices or limits). Add the pricing, plan, limit, trial, integration and account-rule facts the website states that are missing. When two live pages disagree with each other, keep the current fact and do not choose a side. Do not add facts about competitor prices. Return only the facts.`,
      maxTokens: 8000,
      effort: "low",
    });
    const decision = decideFactsUpdate(before, out);
    const now = new Date().toISOString();

    // Save the check time in every case, so a failed or unchanged check is not repeated for every article in a batch.
    const next = withDefaults((await ctx.db.select().from(schema.sites).where(eq(schema.sites.id, ctx.site.id)).limit(1))[0]?.config ?? ctx.config);
    next.business.factsRefreshedAt = now;
    if (decision.kind === "changed") next.business.productFacts = decision.facts;
    await ctx.db.update(schema.sites).set({ config: next }).where(eq(schema.sites.id, ctx.site.id));
    ctx.config.business.factsRefreshedAt = now;

    if (decision.kind === "changed") {
      ctx.config.business.productFacts = decision.facts;
      return {
        status: "updated",
        note: `Approved facts updated from ${all.length} page(s): ${factLines(before).length} lines before, ${factLines(decision.facts).length} now (${decision.added.length} added, ${decision.removed.length} removed).`,
        removed: decision.removed,
        added: decision.added,
      };
    }
    if (decision.kind === "same") return { status: "unchanged", note: `The approved facts already match the website (${all.length} page(s) checked).`, removed: [], added: [] };
    return {
      status: "unchanged",
      note:
        decision.kind === "shrunk"
          ? "The approved facts were not changed, because the AI's new list was much shorter than the saved one. Check them in Settings."
          : "The approved facts were not changed, because the AI returned no facts.",
      removed: [],
      added: [],
    };
  } catch (e) {
    return { status: "failed", note: `The approved facts could not be checked against the website: ${(e as Error).message.slice(0, 200)}`, removed: [], added: [] };
  }
}
