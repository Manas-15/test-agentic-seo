import "server-only";
import { getDb } from "@/db";
import { analyzeAnswer, askChatGpt, type Brand } from "@/lib/integrations/ai-assistants";
import { loadPlatformAi } from "@/lib/platform-ai";
import type { BrandShare, PromptCheck, PromptVisibility, VisibilitySignals } from "@/lib/ai-visibility-check";

// One test question per buyer type. The questions never name the business, so a mention is a fair test of
// whether an AI assistant brings the site up on its own. The competitor question may name rivals.
const TYPES = ["article", "listicle", "comparison", "alternatives", "template", "prompts", "competitor", "problem"] as const;

/** A short brand name from the page title, such as "Goodwin Electric" from "Goodwin Electric | Home". */
function brandName(title: string, host: string): string {
  const first = title.split(/\s[|\-–—:]\s|[|–—]/)[0]?.trim() ?? "";
  return first && first.length <= 40 ? first : host.split(".")[0];
}

/**
 * Asks ChatGPT, with web search on, the buyer questions for this site, then checks whether the site is named
 * in each answer. Uses the platform's AI key. Returns a reason instead of results when the test cannot run.
 */
export async function checkPromptVisibility(r: VisibilitySignals): Promise<PromptVisibility> {
  const db = await getDb();
  const ai = await loadPlatformAi(db).catch(() => null);
  const key = ai?.keys.openaiKey || (ai?.llm.provider === "openai" ? ai?.keys.llmApiKey : undefined);
  if (!ai) return { status: "skipped", reason: "The AI settings have not been saved yet, so no questions were asked. An admin can set them on the AI admin page." };
  if (!key) {
    return {
      status: "skipped",
      reason: `The prompt test asks ChatGPT, which needs an OpenAI API key. The saved main key is for ${ai.llm.provider}, so it cannot be used. An admin can add an OpenAI key in the OpenAI API key field on the AI admin page.`,
    };
  }

  const model = ai.models.chatgpt;
  const host = new URL(r.origin).hostname.replace(/^www\./, "");
  const brand: Brand = { name: brandName(r.pageTitle, host), domain: host };

  // Business profile and keywords, drawn from the site's own pages (the public checker has no saved profile).
  const brief = await askChatGpt(
    key,
    model,
    `Here is the start of a business website. Title: "${r.pageTitle}". Description: "${r.pageDescription}". Text: "${r.pageExcerpt}".
Describe the business the way its own profile would, using only what the text supports. Reply with only a JSON object shaped {"business": "one sentence on what it sells and to whom", "location": "city and region, or empty", "services": ["up to 6 services or products"], "keywords": ["up to 8 search keywords a buyer would type"]}. No other text.`,
    "US",
  )
    .then((a) => {
      const json = a.text.match(/\{[\s\S]*\}/);
      const parsed = json ? (JSON.parse(json[0]) as { business?: string; location?: string; services?: string[]; keywords?: string[] }) : {};
      return {
        business: String(parsed.business ?? ""),
        location: String(parsed.location ?? ""),
        services: (parsed.services ?? []).map(String).slice(0, 6),
        keywords: (parsed.keywords ?? []).map(String).slice(0, 8),
      };
    })
    .catch(() => ({ business: "", location: "", services: [], keywords: [] }));
  const profile = [
    brief.business && `Business: ${brief.business}`,
    brief.location && `Location: ${brief.location}`,
    brief.services.length && `Services: ${brief.services.join(", ")}`,
    brief.keywords.length && `Keywords buyers search: ${brief.keywords.join(", ")}`,
  ]
    .filter(Boolean)
    .join("\n");

  const plan = await askChatGpt(
    key,
    model,
    `A business website is titled "${r.pageTitle}". Its description is "${r.pageDescription}".
${profile ? `Business profile, from its website:\n${profile}\n` : ""}
Write one prompt for each type below that a potential customer might type into an AI assistant about this business. Use the services, location and keywords above, the way a buyer would phrase them. Do not name the business in any question.
Types, in this order: ${TYPES.join(", ")}.
- article: a how-to or guide question
- listicle: a "best ... " question
- comparison: a "X vs Y" question
- alternatives: an "alternatives to ..." question
- template: a question asking for a template or example
- prompts: a question asking for prompt or query ideas
- competitor: a question asking who the main competitors are
- problem: a prompt describing a problem the customer needs solved right now
Reply with only a JSON array of objects shaped {"type": "...", "prompt": "..."}. No other text.`,
    "US",
  )
    .then((a) => {
      const json = a.text.match(/\[[\s\S]*\]/);
      const parsed: unknown = json ? JSON.parse(json[0]) : null;
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((p): p is { type: string; prompt: string } => typeof p === "object" && p !== null && typeof (p as { type?: unknown }).type === "string" && typeof (p as { prompt?: unknown }).prompt === "string")
        .slice(0, TYPES.length);
    })
    .catch(() => []);
  if (plan.length === 0) return { status: "skipped", reason: "The test questions could not be written for this site. Try again in a few minutes." };

  const answers = await Promise.allSettled(plan.map((p) => askChatGpt(key, model, p.prompt, "US")));
  const answered = answers.map((res) => (res.status === "fulfilled" ? res.value : null));

  // Competitors are the companies the competitor answer names, so the share table compares like the core app does.
  const compIndex = plan.findIndex((p) => p.type === "competitor");
  const compText = compIndex >= 0 ? answered[compIndex]?.text ?? "" : "";
  const rivals: Brand[] = compText
    ? await askChatGpt(
        key,
        model,
        `Here is an AI answer about companies that compete in this market:\n\n${compText}\n\nList the companies it names, up to 8, excluding "${brand.name}". Reply with only a JSON array shaped [{"name": "...", "domain": "..."}]. Use the company's website domain, such as example.com, or "" if you do not know it. No other text.`,
        "US",
      )
        .then((a) => {
          const json = a.text.match(/\[[\s\S]*\]/);
          const parsed: unknown = json ? JSON.parse(json[0]) : null;
          if (!Array.isArray(parsed)) return [];
          return parsed
            .filter((c): c is { name: string; domain?: string } => typeof c === "object" && c !== null && typeof (c as { name?: unknown }).name === "string")
            .map((c) => ({ name: c.name.trim(), domain: (c.domain ?? "").toLowerCase().replace(/^www\./, "").trim() }))
            .filter((c) => c.name && c.name.toLowerCase() !== brand.name.toLowerCase() && c.domain !== brand.domain)
            .slice(0, 8);
        })
        .catch(() => [])
    : [];

  const checks: PromptCheck[] = plan.map((p, i) => {
    const res = answered[i];
    if (!res) return { type: p.type, prompt: p.prompt, named: false, cited: false, failed: true, competitors: [] };
    const a = analyzeAnswer(res, brand, rivals);
    return { type: p.type, prompt: p.prompt, named: a.mentioned, cited: a.cited, competitors: a.competitors };
  });

  const ran = checks.filter((c) => !c.failed);
  const share: BrandShare[] = [
    { name: brand.name, count: ran.filter((c) => c.named).length, you: true },
    ...rivals.map((c) => ({ name: c.name, count: ran.filter((k) => k.competitors.includes(c.name)).length, you: false })),
  ].sort((a, b) => b.count - a.count);
  return { status: "done", engine: "ChatGPT", brand: brand.name, checks, share };
}
