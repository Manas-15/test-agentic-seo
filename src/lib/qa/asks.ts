// Turns a failed QA report into a short list of specific things to change, in plain words.
// Pure functions, client-safe. The "Needs your decision" badge shows this list.

import { AREA_GUIDE, guideFor } from "./guide";

export type AskWhere = "title" | "metaTitle" | "metaDescription" | "body" | "image" | "settings";

export type Ask = {
  id: string;
  /** Short name of the problem. */
  title: string;
  /** The specific change to make, with the numbers from the report. */
  ask: string;
  /** Where to make it. */
  where: AskWhere;
  /** Settings section for a "settings" ask, or a related settings page for others. */
  setting?: { label: string; section: string };
  /** True when only a person can do it, because it needs a fact, an image or a decision. The writer cannot. */
  needsYou: boolean;
  /** True for a must-fix item. False for an improvement. */
  must: boolean;
};

export type AskInput = {
  checks: { id: string; label: string; passed: boolean; critical: boolean; detail: string }[];
  areaScores: Record<string, number>;
  criticalFails: string[];
  requiredFixes: string[];
};

/** True when the AI editor says the approved product facts disagree with the live website. Rewriting the article cannot fix this. */
export function isFactsConflict(text: string): boolean {
  return /update the approved facts|approved facts? (?:conflict|disagree|are outdated)|conflicts? with (?:the )?approved facts|outdated fact/i.test(text);
}

export const WHERE_LABEL: Record<AskWhere, string> = {
  title: "Edit draft > Title",
  metaTitle: "Edit draft > Meta title",
  metaDescription: "Edit draft > Meta description",
  body: "Edit draft > Body",
  image: "Change cover, or add an image in Edit draft",
  settings: "Settings",
};

const AREA_LABEL: Record<string, string> = {
  intent: "Search intent",
  structure: "Structure",
  voice: "Human voice",
  seo: "SEO",
  accuracy: "Accuracy",
  sources: "Sources",
  assets: "Images, CTA, schema",
  readiness: "Ready to publish",
};

const WHERE_BY_CHECK: Record<string, AskWhere> = {
  keyword_title: "title",
  title_seo: "title",
  meta_title: "metaTitle",
  meta_keyword: "metaDescription",
  meta_description: "metaDescription",
  images: "image",
  cover: "image",
  product_image: "image",
  image_alt: "body",
  product_numbers: "settings",
};

/** Checks the writer cannot fix alone: they need an image, a real fact or a decision from a person. */
export const NEEDS_YOU = new Set(["images", "product_image", "product_numbers", "word_count", "claims_sourced", "no_overlap", "links_work"]);

/** Where an AI editor line says the change goes, from the words it starts with. */
function whereFromText(text: string): AskWhere {
  if (/^meta description/i.test(text)) return "metaDescription";
  if (/^(meta title|title tag)/i.test(text)) return "metaTitle";
  if (/^title\b/i.test(text)) return "title";
  if (/^(hero|cover|image)/i.test(text)) return "image";
  return "body";
}

/** The one specific sentence for a failed check, using the numbers in its detail. */
function specificAsk(id: string, detail: string): string {
  const words = detail.match(/(\d+) words \(minimum (\d+)\)/);
  if (id === "word_count" && words) {
    const more = Math.max(0, Number(words[2]) - Number(words[1]));
    return `The article has ${words[1]} words and needs ${words[2]}. Add about ${more} words: a real example, a step, or the answer to a question readers ask. Only use facts you can confirm.`;
  }
  if (id === "images") return "Add at least one image. Use Change cover, or pick an approved screenshot from your image library.";
  if (id === "product_image") return "Add one approved product screenshot from your image library.";
  if (id === "claims_sourced") {
    const para = detail.match(/First: "([^"]+)"/)?.[1];
    return `${para ? `Find the paragraph that starts "${para}". ` : ""}If it says how your product handles data, add a link to your privacy or security page. If it only describes a feature, reword it so it makes no data claim.`;
  }
  if (id === "tldr") return "Add a TL;DR with 2 to 3 short bullets right under the first paragraph.";
  if (id === "faq") return "Add a FAQ section at the end with 3 to 5 questions a buyer asks, each with a 1 to 3 sentence answer.";
  if (id === "keyword_intro") return `${detail} Rewrite the first paragraph so it says the keyword once.`;
  if (id === "no_overlap" || id === "links_work" || id === "product_numbers") return detail;
  const guide = guideFor(id);
  return `${detail} ${guide.steps[0] ?? ""}`.trim();
}

/** The list of changes for a report. Must-fix first, then improvements, then anything only the AI review raised. */
export function buildAsks(qa: AskInput): Ask[] {
  const asks: Ask[] = [];
  for (const c of qa.checks) {
    if (c.passed) continue;
    const guide = guideFor(c.id);
    const where = WHERE_BY_CHECK[c.id] ?? "body";
    asks.push({
      id: c.id,
      title: c.label,
      ask: specificAsk(c.id, c.detail),
      where,
      setting: guide.setting,
      needsYou: NEEDS_YOU.has(c.id),
      must: c.critical,
    });
  }
  qa.criticalFails.forEach((text, i) => {
    // Code check failures are already listed above. These are the AI editor's own findings.
    if (qa.checks.some((c) => !c.passed && text.startsWith(`${c.label}:`))) return;
    if (isFactsConflict(text)) {
      asks.push({
        id: "facts-conflict",
        title: "Your approved facts do not match your live website",
        ask: `${text} The writer follows the approved facts, so it cannot fix this by rewriting. Update the approved facts first.`,
        where: "settings",
        setting: { label: "Approved product facts (Business profile)", section: "business" },
        needsYou: true,
        must: true,
      });
      return;
    }
    asks.push({ id: `ai-${i}`, title: "AI editor found a problem", ask: text, where: "body", needsYou: /approved facts|source|invented|not in the brief|ship date|confirm/i.test(text), must: true });
  });
  for (const [area, score] of Object.entries(qa.areaScores)) {
    if (score >= 3) continue;
    const guide = AREA_GUIDE[area];
    asks.push({
      id: `area-${area}`,
      title: `${AREA_LABEL[area] ?? area} scored ${score} out of 5`,
      ask: guide ? `${guide.what} ${guide.steps[0] ?? ""}`.trim() : "Raise this score.",
      where: "body",
      setting: guide?.setting,
      needsYou: area === "accuracy" || area === "sources",
      must: true,
    });
  }
  // Specific lines from the AI editor, except the generic "Raise the X score" line and ones already shown.
  qa.requiredFixes.forEach((text, i) => {
    if (/^Raise the ".+" area score/.test(text)) return;
    if (asks.some((a) => text.startsWith(`${a.title}:`))) return;
    asks.push({ id: `fix-${i}`, title: "Required fix", ask: text, where: whereFromText(text), needsYou: false, must: true });
  });
  return asks.sort((a, b) => Number(b.must) - Number(a.must) || Number(b.needsYou) - Number(a.needsYou));
}
