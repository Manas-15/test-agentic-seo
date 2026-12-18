// Automatic fixes for the QA checks that have one correct answer. Pure functions, no I/O.
// Each fix changes text only in a way a person can check by reading the diff. Anything that needs a
// fact, a number or a new sentence is NOT fixed here; it stays on the list for a human.

import { SENSITIVE, WRITER_NOTES_HEADING, disallowedExternalLinks, containsKeyword, links, proseFromMarkdown, runChecks, type CheckInput, type CheckResult, type CheckRules } from "./checks";
import { privacyLink } from "./suggest";
import { PARAGRAPH_MAX_WORDS, TITLE_MAX_CHARS } from "./limits";

export type AppliedFix = { checkId: string; what: string };

export type AutoFixResult = {
  input: CheckInput;
  applied: AppliedFix[];
  before: CheckResult[];
  after: CheckResult[];
  /** Checks that still fail after the fixes. These need a person or the writer. */
  remaining: CheckResult[];
};

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Em and en dashes become commas, colons or periods, the way a person would write them. */
export function fixEmDashes(text: string): string {
  return text
    // An em dash is always replaced. An en dash only when spaced, the same rule the em dash check uses, so 2020–2024 stays.
    .replace(/\s*—\s*|\s+–\s+/g, ", ")
    .replace(/([.!?:;])\s*,\s*/g, "$1 ")
    .replace(/,\s*([.,;:!?])/g, "$1");
}

/** Links to the www or bare host of the site are rewritten to the canonical host from the site URL. */
export function fixCanonicalHost(markdown: string, siteUrl: string): string {
  let canonical: URL;
  try {
    canonical = new URL(siteUrl);
  } catch {
    return markdown;
  }
  const host = canonical.hostname.toLowerCase().replace(/^www\./, "");
  const re = new RegExp(`https?://(?:www\\.)?${escapeRe(host)}(?=[/?#)\\s"'>]|$)`, "gi");
  return markdown.replace(re, (match) => {
    const target = `${canonical.protocol}//${canonical.hostname.toLowerCase()}`;
    return match.toLowerCase() === target.toLowerCase() ? match : target;
  });
}

/** A second H1 in the body becomes an H2. The title is already the H1. */
export function fixExtraH1(markdown: string): string {
  return markdown.replace(/^#\s+/gm, "## ");
}


// ---- Fixes that build text from the draft's own sentences. They never add a fact, number or claim the draft does not already make. ----

const QUESTION_START = /^(how|what|why|is|are|can|do|does|when|which|should)\b/i;

/** True for a line that is prose: not a heading, list item, table row, image, quote or HTML. */
const isProseBlock = (block: string) => !/^\s*(#|[-*+]\s|\d+\.\s|\||!\[|>|<)/.test(block);

const blocksOf = (md: string) => md.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);

/** Sentences of a plain-text block. */
function sentencesOf(text: string): string[] {
  return text.replace(/\s+/g, " ").trim().match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g)?.map((x) => x.trim()).filter(Boolean) ?? [];
}

/**
 * Keeps only the first "## TL;DR" section of the article. A later TL;DR section (from a refresh that kept the page's own
 * TL;DR and added another) is removed up to the next H2. Returns the markdown unchanged when there is at most one.
 */
export function removeExtraTldr(markdown: string): string {
  const lines = markdown.split("\n");
  const isTldr = (l: string) => /^##\s+TL;?DR\b/i.test(l.trim());
  const starts = lines.map((l, i) => (isTldr(l) ? i : -1)).filter((i) => i >= 0);
  if (starts.length <= 1) return markdown;
  const drop = new Set<number>();
  for (const start of starts.slice(1)) {
    // Only the heading and its bullet list go. Prose after the list stays.
    let end = start + 1;
    while (end < lines.length && lines[end].trim() === "") end++;
    while (end < lines.length && /^\s*([-*+]|\d+\.)\s/.test(lines[end])) end++;
    for (let i = start; i < end; i++) drop.add(i);
  }
  return lines.filter((_, i) => !drop.has(i)).join("\n").replace(/\n{3,}/g, "\n\n");
}

/** "## TL;DR" with the first sentence of the first paragraphs, placed before the first H2. Only when the article has no TL;DR near the top. */
export function addTldr(markdown: string): string {
  const head = markdown.slice(0, Math.max(1200, Math.floor(markdown.length * 0.2)));
  if (/tl;?dr/i.test(head) || /^##\s+TL;?DR\b/im.test(markdown)) return markdown;
  const bullets: string[] = [];
  for (const block of blocksOf(markdown)) {
    if (!isProseBlock(block)) continue;
    const first = sentencesOf(proseFromMarkdown(block))[0];
    if (first && first.split(/\s+/).length >= 6 && first.split(/\s+/).length <= 30 && !bullets.includes(first)) bullets.push(first);
    if (bullets.length === 3) break;
  }
  if (bullets.length < 2) return markdown;
  const tldr = ["## TL;DR", "", ...bullets.map((b) => `- ${b}`), ""].join("\n");
  const firstH2 = markdown.search(/^##\s/m);
  return firstH2 < 0 ? `${markdown.trim()}\n\n${tldr}\n` : `${markdown.slice(0, firstH2)}${tldr}\n${markdown.slice(firstH2)}`;
}

/**
 * A "## FAQ" section at the end. The questions come from the keyword and from headings that already ask a question.
 * Each answer is the first one to two sentences of the text under that heading. Needs at least 2 questions.
 */
export function addFaq(markdown: string, keyword: string): string {
  if (/^#{2,3}\s.*(faq|frequently asked)/im.test(markdown)) return markdown;
  const items: { q: string; a: string }[] = [];
  const answer = (text: string) => sentencesOf(proseFromMarkdown(text)).slice(0, 2).join(" ");

  const kwBlock = blocksOf(markdown).find((b) => isProseBlock(b) && keyword && containsKeyword(proseFromMarkdown(b), keyword));
  if (kwBlock && keyword) {
    const a = answer(kwBlock);
    if (a) items.push({ q: `What is ${keyword.replace(/^what is /i, "")}?`, a });
  }
  const sections = markdown.split(/^##\s+/m).slice(1);
  for (const sec of sections) {
    const [titleLine, ...rest] = sec.split("\n");
    const title = titleLine.trim();
    if (!QUESTION_START.test(title) || /faq|tl;?dr/i.test(title)) continue;
    const q = title.endsWith("?") ? title : /^how it works$/i.test(title) ? "How does it work?" : `${title}?`;
    const para = blocksOf(rest.join("\n")).find(isProseBlock);
    const a = para ? answer(para) : "";
    if (a && !items.some((i) => i.q.toLowerCase() === q.toLowerCase())) items.push({ q, a });
    if (items.length === 4) break;
  }
  if (items.length < 2) return markdown;
  return `${markdown.trim()}\n\n## FAQ\n\n${items.map((i) => `### ${i.q}\n\n${i.a}`).join("\n\n")}\n`;
}

/** Adds "For details, read our privacy policy" with a link to the business's own page to each paragraph that makes a privacy or data claim without one. */
export function addPrivacyLinks(markdown: string, docUrls: string[], siteHost?: string): string {
  const link = privacyLink(docUrls);
  if (!link) return markdown;
  const docs = docUrls.map((d) => d.replace(/\/+$/, ""));
  return markdown
    .split(/(\n\s*\n)/)
    .map((block) => {
      if (!isProseBlock(block) || !SENSITIVE.test(proseFromMarkdown(block))) return block;
      const sourced = links(block).some((l) => l.href.startsWith("/") || docs.some((d) => l.href.startsWith(d)) || (siteHost && l.href.includes(siteHost)));
      return sourced ? block : `${block.trimEnd()} For details, read our [${link.name}](${link.url}).`;
    })
    .join("");
}

/** Turns links that are not on the allowlist into plain text (the link text stays). Images and the site's own links are untouched. */
export function unlinkDisallowedExternal(markdown: string, allowedHosts: string[], siteUrl: string): string {
  const bad = new Set(disallowedExternalLinks(markdown, allowedHosts, siteUrl).map((l) => l.href));
  if (!bad.size) return markdown;
  return markdown.replace(/(?<!!)\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (m, text, href) => (bad.has(href) ? text : m));
}

/** Removes a "Writer notes" section (heading or bold label) up to the next heading, or to the end of the article. */
export function stripWriterNotes(markdown: string): string {
  const lines = markdown.split("\n");
  const out: string[] = [];
  let skipping = false;
  for (const line of lines) {
    if (WRITER_NOTES_HEADING.test(line)) {
      skipping = true;
      continue;
    }
    if (skipping && /^#{1,6}\s/.test(line)) skipping = false;
    if (!skipping) out.push(line);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

/** Splits a plain paragraph over the word limit at sentence ends into parts of similar length. No words are added or removed. */
export function splitLongParagraphs(markdown: string): string {
  return markdown
    .split(/(\n\s*\n)/)
    .map((block) => {
      const text = block.trim();
      if (!text || !isProseBlock(text) || /^```/.test(text)) return block;
      const wordCount = text.split(/\s+/).length;
      if (wordCount <= PARAGRAPH_MAX_WORDS) return block;
      const sents = sentencesOf(text);
      if (sents.length < 2) return block;
      const parts = Math.ceil(wordCount / (PARAGRAPH_MAX_WORDS - 10));
      const target = wordCount / parts;
      const paras: string[] = [];
      let cur: string[] = [];
      let curWords = 0;
      for (const sent of sents) {
        const w = sent.split(/\s+/).length;
        if (cur.length && curWords + w / 2 > target && paras.length < parts - 1) {
          paras.push(cur.join(" "));
          cur = [];
          curWords = 0;
        }
        cur.push(sent);
        curWords += w;
      }
      if (cur.length) paras.push(cur.join(" "));
      return paras.join("\n\n");
    })
    .join("");
}

/**
 * A title over the limit is cut at the last natural break (colon, comma, bracket, dash or "and") that leaves a title within the limit
 * that still contains the keyword. The keyword keeps its position, because only the end is cut. Returns the title unchanged when no break fits.
 */
export function shortenTitle(title: string, keyword: string, max = TITLE_MAX_CHARS): string {
  if (title.length <= max) return title;
  const cuts = [...title.matchAll(/\s*(?:[:,(\u2013\u2014]|\s-\s|\sand\s|\swith\s|\sfor\s)/gi)].map((m) => m.index!).filter((i) => i > 0);
  for (const i of cuts.reverse()) {
    const cut = title.slice(0, i).replace(/[\s:,(\u2013\u2014-]+$/, "").trim();
    if (cut.length <= max && cut.length >= 12 && containsKeyword(cut, keyword)) return cut;
  }
  return title;
}

/** A blank line before and after every heading outside code fences, so each heading renders as a heading and never runs into a paragraph. */
export function fixHeadingSpacing(markdown: string): string {
  const lines = markdown.split("\n");
  const out: string[] = [];
  let fenced = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    const heading = !fenced && /^#{1,6}\s+\S/.test(line);
    if (heading && out.length && out[out.length - 1].trim() !== "") out.push("");
    out.push(line);
    if (heading && i + 1 < lines.length && lines[i + 1].trim() !== "") out.push("");
  }
  return out.join("\n");
}

const FIXES: { checkId: string; what: string; fix: (input: CheckInput, rules: CheckRules) => CheckInput }[] = [
  {
    checkId: "em_dash",
    what: "Replaced em and en dashes with commas, colons or periods",
    fix: (input, rules) =>
      rules.banEmDash
        ? {
            ...input,
            // A kept live title keeps its dash (see the em dash check).
            title: (input.protectTitle ?? input.isRefresh) ? input.title : fixEmDashes(input.title),
            metaTitle: (input.protectTitle ?? input.isRefresh) ? input.metaTitle : fixEmDashes(input.metaTitle),
            metaDescription: fixEmDashes(input.metaDescription),
            bodyMarkdown: fixEmDashes(input.bodyMarkdown),
          }
        : input,
  },
  {
    checkId: "title_seo",
    what: "Shortened the title at a natural break so it fits the limit and keeps the keyword",
    fix: (input) => (input.protectTitle ?? input.isRefresh ? input : { ...input, title: shortenTitle(input.title, input.keyword) }),
  },
  {
    checkId: "canonical_host",
    what: "Pointed internal links at the canonical host from the site URL",
    fix: (input, rules) => ({ ...input, bodyMarkdown: fixCanonicalHost(input.bodyMarkdown, rules.siteUrl) }),
  },
  {
    checkId: "no_h1",
    what: "Turned extra H1 headings in the body into H2",
    fix: (input) => ({ ...input, bodyMarkdown: fixExtraH1(input.bodyMarkdown) }),
  },
  {
    checkId: "external_links_allowed",
    what: "Turned links that are not on the brief's list into plain text",
    fix: (input, rules) => (rules.allowedExternalHosts ? { ...input, bodyMarkdown: unlinkDisallowedExternal(input.bodyMarkdown, rules.allowedExternalHosts, rules.siteUrl) } : input),
  },
  {
    checkId: "no_writer_notes",
    what: 'Removed the "Writer notes" section from the article body',
    fix: (input) => ({ ...input, bodyMarkdown: stripWriterNotes(input.bodyMarkdown) }),
  },
  {
    checkId: "long_paragraphs",
    what: "Split paragraphs longer than the limit at sentence ends",
    fix: (input) => ({ ...input, bodyMarkdown: splitLongParagraphs(input.bodyMarkdown) }),
  },
  {
    checkId: "tldr",
    what: "Added a TL;DR from the first sentences of the article",
    fix: (input) => ({ ...input, bodyMarkdown: addTldr(input.bodyMarkdown) }),
  },
  {
    checkId: "faq",
    what: "Added an FAQ section from the keyword and the question headings, with answers taken from the article",
    fix: (input) => ({ ...input, bodyMarkdown: addFaq(input.bodyMarkdown, input.keyword) }),
  },
  {
    checkId: "claims_sourced",
    what: "Linked privacy and data paragraphs to your official page",
    fix: (input, rules) => ({ ...input, bodyMarkdown: addPrivacyLinks(input.bodyMarkdown, rules.docUrls ?? []) }),
  },
];

/**
 * Runs the QA checks, applies every automatic fix for a check that failed, then runs the checks again.
 * A fix is listed in `applied` only when its check failed before and passes after.
 */
export function autoFixDraft(input: CheckInput, rules: CheckRules): AutoFixResult {
  // Heading spacing is always normalised. There is no check for it, so it is listed here directly.
  const spaced = fixHeadingSpacing(input.bodyMarkdown);
  const spacing: AppliedFix[] = spaced !== input.bodyMarkdown ? [{ checkId: "heading_spacing", what: "Added a blank line before and after headings" }] : [];
  if (spacing.length) input = { ...input, bodyMarkdown: spaced };
  const deduped = removeExtraTldr(input.bodyMarkdown);
  if (deduped !== input.bodyMarkdown) input = { ...input, bodyMarkdown: deduped };
  const before = runChecks(input, rules).checks;
  const failed = new Set(before.filter((c) => !c.passed).map((c) => c.id));
  let current = input;
  const candidates: AppliedFix[] = [];
  for (const f of FIXES) {
    if (!failed.has(f.checkId)) continue;
    const next = f.fix(current, rules);
    if (next !== current) {
      current = next;
      candidates.push({ checkId: f.checkId, what: f.what });
    }
  }
  const after = runChecks(current, rules).checks;
  const passedAfter = new Set(after.filter((c) => c.passed).map((c) => c.id));
  const applied = [...spacing, ...candidates.filter((c) => passedAfter.has(c.checkId))];
  return { input: current, applied, before, after, remaining: after.filter((c) => !c.passed) };
}
