import { proseFromMarkdown, runChecks, words, type CheckResult } from "@/lib/qa/checks";
import { MARKETING_URL } from "@/lib/company";

// Scores one blog post on three groups: SEO (search ranking), AEO (answer engines: direct answers and FAQ)
// and GEO (generative engines: sources, facts and structure AI can quote). Each group score is the share of
// its checks that pass, 0-100. Pure code, no AI call, so the admin can score every post for free.

export type ScoreGroup = "seo" | "aeo" | "geo";
export type ScoredCheck = { group: ScoreGroup; label: string; passed: boolean; detail: string };
export type PostScores = { seo: number; aeo: number; geo: number; checks: ScoredCheck[] };

export type ScoreInput = {
  title: string;
  description: string;
  keyword: string;
  faq: { q: string; a: string }[];
  bodyMarkdown: string;
};

// Banned filler phrases in the spirit of the public page checker.
const BANNED = ["delve", "unlock", "harness", "game-changer", "game-changing", "seamless", "robust", "cutting-edge", "in today's fast-paced world", "let's dive in", "ever-evolving", "it is important to note"];

const AEO_IDS = new Set(["answer_first", "varied_starts"]);
const GEO_IDS = new Set(["claims_sourced", "product_numbers"]);

/** The group a runChecks result belongs to. Code checks not listed here count as SEO. */
function groupOf(id: string): ScoreGroup {
  if (AEO_IDS.has(id)) return "aeo";
  if (GEO_IDS.has(id)) return "geo";
  return "seo";
}

export function scorePost(input: ScoreInput): PostScores {
  const body = input.bodyMarkdown;
  const keyword = input.keyword.trim() || input.title;
  const base = runChecks(
    { title: input.title, metaTitle: input.title, metaDescription: input.description, bodyMarkdown: body, keyword, isRefresh: false },
    {
      maxReadingGrade: 7,
      banEmDash: false,
      bannedPhrases: BANNED,
      minWords: 600,
      minImages: 0,
      imagesCritical: false,
      ctaUrls: [],
      siteUrl: MARKETING_URL,
    },
  );

  const checks: ScoredCheck[] = base.checks.map((c: CheckResult) => ({ group: groupOf(c.id), label: c.label, passed: c.passed, detail: c.detail }));

  // Own checks: structure and facts that search engines and AI answers use.
  const h2 = (body.match(/^##\s/gm) ?? []).length;
  const intro = body.split(/^##\s/m)[0] ?? "";
  const introWords = words(proseFromMarkdown(intro)).length;
  const external = (body.match(/\]\(https?:\/\/[^)]+\)/g) ?? []).length;
  const listItems = (body.match(/^\s*(?:[-*+]|\d+\.)\s+/gm) ?? []).length;
  const tableRows = (body.match(/^\s*\|.*\|\s*$/gm) ?? []).length;
  const wordCount = words(proseFromMarkdown(body)).length;

  checks.push(
    { group: "seo", label: "Article length", passed: wordCount >= 600, detail: `${wordCount} words (target 600 or more).` },
    { group: "seo", label: "Clear sections", passed: h2 >= 4, detail: `${h2} H2 sections (target 4 or more).` },
    { group: "aeo", label: "Direct answer up front", passed: introWords >= 20 && introWords <= 90, detail: `The intro before the first H2 is ${introWords} words (target 20 to 90). Answer the question in it.` },
    { group: "aeo", label: "FAQ", passed: input.faq.length >= 3, detail: `${input.faq.length} FAQ questions (target 3 or more).` },
    { group: "geo", label: "Sources linked", passed: external >= 2, detail: `${external} external source links (target 2 or more).` },
    { group: "geo", label: "Lists, steps or tables", passed: listItems + tableRows >= 3, detail: `${listItems} list items and ${tableRows} table rows (target 3 or more). AI answers quote these.` },
  );

  const score = (g: ScoreGroup) => {
    const mine = checks.filter((c) => c.group === g);
    if (!mine.length) return 0;
    return Math.round((100 * mine.filter((c) => c.passed).length) / mine.length);
  };
  return { seo: score("seo"), aeo: score("aeo"), geo: score("geo"), checks };
}

export const scoreTone = (n: number) => (n >= 85 ? "good" : n >= 60 ? "fair" : "poor");
