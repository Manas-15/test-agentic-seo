// Ready-to-use fixes for failed QA checks. Each suggestion is a few options the writer can copy into the draft.
// Pure functions, no I/O, client-safe. The QA report shows them in yellow next to the check.

import { SENSITIVE, links, proseFromMarkdown, words } from "./checks";

/** Where an option goes in the draft: a field, a paragraph it replaces, the top, or the end (default). */
export type FixOption = {
  label: string;
  text: string;
  field?: "title" | "metaTitle" | "metaDescription";
  from?: string;
  place?: "top" | "end";
};
export type Suggestion = { checkId: string; options: FixOption[]; note?: string };

export type SuggestInput = {
  title: string;
  keyword: string;
  metaTitle: string;
  metaDescription: string;
  bodyMarkdown: string;
  /** Official pages that back privacy, security and data claims (one URL each). */
  docUrls: string[];
  /** Conversion pages for the call to action (one URL each). */
  ctaUrls: string[];
  bannedPhrases: string[];
  failedIds: string[];
};

const ACRONYMS: Record<string, string> = { chatgpt: "ChatGPT", seo: "SEO", aeo: "AEO", geo: "GEO", ai: "AI", gemini: "Gemini", saas: "SaaS", ga4: "GA4" };
const PLAIN_SWAPS: Record<string, string> = {
  delve: "look at",
  unlock: "open",
  harness: "use",
  "game-changer": "big change",
  "game-changing": "big",
  seamless: "smooth",
  robust: "solid",
  "cutting-edge": "modern",
  "ever-evolving": "changing",
  "let's dive in": "here is",
  "it is important to note": "note that",
  "in today's fast-paced world": "today",
  "whether you're a": "if you are a",
};

const SMALL_WORDS = new Set(["a", "an", "the", "and", "or", "of", "to", "in", "on", "for", "with", "vs", "at", "by", "from"]);

/** "why chatgpt doesn't mention my business" -> "Why ChatGPT Doesn't Mention My Business" */
export function titleCase(s: string): string {
  return s
    .trim()
    .split(/\s+/)
    .map((w, i) => {
      const lower = w.toLowerCase();
      if (ACRONYMS[lower]) return ACRONYMS[lower];
      return i === 0 || !SMALL_WORDS.has(lower) ? w.charAt(0).toUpperCase() + w.slice(1) : w;
    })
    .join(" ");
}

const MAX_TITLE = 60;

function titleOptions(keyword: string): FixOption[] {
  const k = titleCase(keyword);
  const candidates = [k, `${k}: Quick Guide`, `${k}: Step by Step`, `${k}: A Guide`];
  const ok = candidates.filter((c) => c.length <= MAX_TITLE && c.toLowerCase().includes(keyword.toLowerCase()));
  return ok.slice(0, 3).map((text, i) => ({ label: `Option ${i + 1} (${text.length} characters)`, text, field: "title" as const }));
}

/** The first sentences of prose, up to a limit, cut at a word boundary. */
function lead(prose: string, limit: number): string {
  const flat = prose.replace(/\s+/g, " ").trim();
  if (flat.length <= limit) return flat;
  const cut = flat.slice(0, limit);
  return cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:]$/, "") + ".";
}

function sentences(text: string): string[] {
  return text.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
}

function paragraphsOf(md: string): string[] {
  return md.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
}

/** A paragraph is sourced when it links to our own pages or to an official doc page. */
function isSourced(paragraph: string, docUrls: string[]) {
  const docs = docUrls.map((d) => d.replace(/\/+$/, ""));
  return links(paragraph).some((l) => l.href.startsWith("/") || docs.some((d) => l.href.startsWith(d)));
}

export function privacyLink(docUrls: string[]): { url: string; name: string } | null {
  const pick = (re: RegExp) => docUrls.find((u) => re.test(u));
  const privacy = pick(/privacy/i);
  const security = pick(/security/i);
  const any = privacy ?? security ?? docUrls[0];
  if (!any) return null;
  return { url: any, name: privacy ? "privacy policy" : security ? "security page" : "help page" };
}

function dashFree(text: string) {
  return text.replace(/\s*[—–]\s*/g, ", ").replace(/,\s*,/g, ",");
}

export function suggestFixes(input: SuggestInput): Suggestion[] {
  const out: Suggestion[] = [];
  const failed = new Set(input.failedIds);
  const prose = proseFromMarkdown(input.bodyMarkdown);
  const paragraphs = paragraphsOf(input.bodyMarkdown);

  if (failed.has("keyword_title") || failed.has("title_seo") || failed.has("meta_title")) {
    const options = titleOptions(input.keyword);
    out.push({
      checkId: failed.has("title_seo") ? "title_seo" : "keyword_title",
      options,
      note: options.length ? `The current title is ${input.title.length} characters. Pick one of these, which keep the keyword and stay under ${MAX_TITLE}.` : `Shorten the keyword phrase, or use a shorter title that still contains it.`,
    });
  }

  if (failed.has("meta_description") || failed.has("meta_keyword")) {
    const base = lead(prose, 150);
    const cap = input.keyword.charAt(0).toUpperCase() + input.keyword.slice(1);
    const withKeyword = base.toLowerCase().includes(input.keyword.toLowerCase()) ? base : `${cap}: ${base}`;
    const options: FixOption[] = [
      { label: "Option 1", text: lead(withKeyword, 155), field: "metaDescription" as const },
      { label: "Option 2", text: lead(`${cap}? ${base}`, 155), field: "metaDescription" as const },
    ];
    out.push({ checkId: "meta_description", options, note: "The meta description should be 120 to 160 characters and contain the keyword." });
  }

  if (failed.has("tldr")) {
    const [a, b] = sentences(prose);
    const bullets = [a ?? "State the answer in one sentence.", b].filter(Boolean).map((s) => `- ${s}`);
    const text = ["## TL;DR", "", ...bullets].join(String.fromCharCode(10));
    out.push({ checkId: "tldr", options: [{ label: "Add under the title", text, place: "top" as const }], note: "Edit the two bullets so they answer the title question." });
  }

  if (failed.has("cta")) {
    const url = input.ctaUrls[0] ?? "/waitlist";
    out.push({
      checkId: "cta",
      options: [
        { label: "Option 1", text: `Ready to check your own pages? [Start free](${url}).` },
        { label: "Option 2", text: `See how it works and what it costs. [Compare plans](${input.ctaUrls[1] ?? "/pricing"}).` },
      ],
    });
  }

  if (failed.has("claims_sourced")) {
    const link = privacyLink(input.docUrls);
    const flagged = paragraphs.filter((p) => SENSITIVE.test(proseFromMarkdown(p)) && !isSourced(p, input.docUrls)).slice(0, 2);
    const options: FixOption[] = [];
    for (const p of flagged) {
      const offending = sentences(p).find((s) => SENSITIVE.test(s)) ?? "";
      if (link) {
        options.push({ label: "Add a link (if it describes how data is handled)", from: p, text: `${p} For details, read our [${link.name}](${link.url}).` });
        options.push({
          label: "Reword as a feature, with a link",
          from: p,
          text: p.replace(offending, `This page covers what the feature does. For how data is handled, see our [${link.name}](${link.url}).`),
        });
      }
      options.push({ label: "Remove the data sentence", from: p, text: p.replace(offending, "").replace(/\s{2,}/g, " ").trim() });
    }
    out.push({
      checkId: "claims_sourced",
      options,
      note: link
        ? "Pick one option per paragraph. If the paragraph describes how data is stored, used or shared, use a link. The link goes to a page you already run."
        : "Add your privacy and security page URLs under Settings > Business profile > Official pages. Then run QA again, and the link options will appear here.",
    });
  }

  if (failed.has("em_dash")) {
    const fixed = paragraphs.filter((p) => /[—–]/.test(p)).slice(0, 2).map((p) => ({ from: p, text: dashFree(p) }));
    if (fixed.length) out.push({ checkId: "em_dash", options: fixed.map((f, i) => ({ label: `Paragraph ${i + 1} with commas`, text: f.text, from: f.from })) });
  }

  if (failed.has("banned_phrases")) {
    const lower = input.bodyMarkdown.toLowerCase();
    const hits = input.bannedPhrases.filter((p) => p && lower.includes(p.toLowerCase()));
    const options: FixOption[] = [];
    for (const phrase of hits.slice(0, 3)) {
      const swap = PLAIN_SWAPS[phrase.toLowerCase()] ?? "a plainer word";
      const para = paragraphs.find((p) => p.toLowerCase().includes(phrase.toLowerCase()));
      if (para) options.push({ from: para, label: `Replace "${phrase}"`, text: para.replace(new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "ig"), swap) });
    }
    if (options.length) out.push({ checkId: "banned_phrases", options });
  }

  if (failed.has("faq")) {
    const questions = paragraphsOf(input.bodyMarkdown)
      .filter((p) => p.startsWith("## "))
      .map((p) => p.replace(/^##\s+/, "").trim())
      .filter((h) => /^(how|what|why|is|can|do|does|when|which|should)[ :]|[?]$/i.test(h))
      .slice(0, 4)
      .map((h) => `### ${h.endsWith("?") ? h : `How does ${h.charAt(0).toLowerCase() + h.slice(1)} work?`}`);
    if (questions.length) {
      out.push({
        checkId: "faq",
        options: [{ label: "Add these questions, then write the answers", text: `## FAQ\n\n${questions.join("\n\n")}\n\nAnswer each question in 1 to 3 sentences.` }],
        note: "Replace the questions with the ones buyers ask, and write a short answer under each.",
      });
    }
  }

  if (failed.has("word_count")) {
    const sections = input.bodyMarkdown.split(/^## /m).slice(1).map((s) => ({ title: s.split("\n")[0].trim(), words: proseFromMarkdown(s).split(/\s+/).filter(Boolean).length }));
    const shortest = [...sections].filter((s) => !/tl;?dr|faq|example/i.test(s.title)).sort((a, b) => a.words - b.words).slice(0, 2);
    out.push({
      checkId: "word_count",
      options: [],
      note: `Add about ${Math.max(0, 900 - words(prose).length)} words. Expand these shortest sections first: ${shortest.map((s) => `"${s.title}"`).join(" and ") || "the sections with the least detail"}.`,
    });
  }

  return out;
}
