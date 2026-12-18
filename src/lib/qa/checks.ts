// Deterministic content checks. Pure functions: no I/O, safe to unit test.
import {
  ARTICLE_MAX_WORDS,
  KEYWORD_EARLY_WORDS,
  META_DESCRIPTION_MAX_CHARS,
  META_DESCRIPTION_MIN_CHARS,
  META_TITLE_MAX_CHARS,
  OPENER_MAX_WORDS,
  PARAGRAPH_MAX_WORDS,
  SENTENCE_MAX_WORDS,
  TITLE_KEYWORD_MAX_POSITION,
  TITLE_MAX_CHARS,
} from "./limits";

export type CheckResult = { id: string; label: string; passed: boolean; critical: boolean; detail: string };

export type CheckInput = {
  title: string;
  metaTitle: string;
  metaDescription: string;
  bodyMarkdown: string;
  keyword: string;
  isRefresh: boolean;
  /** How-to articles must use a "How to ..." title. */
  isHowTo?: boolean;
  /** Keep the current title (a refresh of a page that already gets search traffic). Defaults to isRefresh. */
  protectTitle?: boolean;
  /** Library images saved on the article (such as the cover chosen with Change cover) that are not written into the body text. */
  coverImages?: { alt: string; assetId: string; /** Picked by a person with Change cover, not made automatically. */ chosen?: boolean }[];
  /** A page (any address outside /blog/): no TL;DR or FAQ is required. */
  isPage?: boolean;
};

export type CheckRules = {
  maxReadingGrade: number;
  banEmDash: boolean;
  bannedPhrases: string[];
  minWords: number;
  minImages: number;
  imagesCritical: boolean;
  ctaUrls: string[];
  siteUrl: string;
  /** The approved product facts text. Product numbers in the article must appear here. */
  approvedFacts?: string;
  /** Official pages that back privacy, security and data-handling claims. */
  docUrls?: string[];
  /** Approved product screenshots (asset ids) and the product name, to require real product images. */
  libraryAssetIds?: string[];
  productName?: string;
  /** Hosts the article may link to outside the site. Set only when the brief says external links are limited to a list. */
  allowedExternalHosts?: string[];
};

const STOP = new Set(["a", "an", "the", "for", "to", "of", "in", "on", "and", "or", "with", "how", "what", "is", "your", "my"]);

/** Position (0-based word index) of the keyword's first meaningful word in the title, or -1. */
export function keywordPosition(title: string, keyword: string): number {
  const t = normalize(title).split(" ");
  const first = normalize(keyword)
    .split(" ")
    .find((w) => w && !STOP.has(w));
  if (!first) return 0;
  const stem = first.replace(/(es|s)$/, "");
  return t.findIndex((w) => w === first || w.replace(/(es|s)$/, "") === stem);
}

export const SENSITIVE =
  /\b(privacy|personal data|your data (?:is|are|stays?|remains?|gets?|never|isn't|stored|used|sent|shared|kept|safe|private|secure|leaves?)|customer data|data is (?:stored|used|sent|shared|kept)|train(?:ed|ing)? (?:on|with) (?:your|customer)|stores? your|retention|encrypt\w*|security|gdpr|soc ?2|hipaa|iso ?27001|compliance|compliant|third[- ]part(?:y|ies) (?:see|access)|never (?:see|store|share)s?)\b/i;
const PRODUCT_CONTEXT =
  /\b(plan|plans|pricing|price|priced|cost|costs|trial|free|upload|uploads|limit|limits|per user|per seat|per month|a month|monthly|annual|yearly|account|sign[- ]?up|subscription|tier|seat|seats|billing|card)\b/i;
const PRODUCT_NUMBER =
  /(?:[$€£₹]\s?\d[\d,]*(?:\.\d+)?|\b(?:rs\.?|inr|usd)\s?\d[\d,]*|\b\d[\d,]*(?:\.\d+)?\s?(?:mb|gb|kb|tb)\b|\b\d+[- ]day\b|\b\d+\s(?:days|months|users|seats|canvases|queries|charts|uploads|files|rows)\b)/gi;

/** "15-day", "15 days" and "15 day" compare equal; "$40" and "$ 40" too. */
export function normNumber(s: string) {
  return s
    .toLowerCase()
    .replace(/[\s,]/g, "")
    .replace(/-day$/, "day")
    .replace(/days$/, "day")
    .replace(/^(?:rs\.?|inr)/, "₹");
}

/** Markdown to plain prose for readability scoring. Drops code, tables, images, headings and link targets. */
export function proseFromMarkdown(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^\s*\|.*\|\s*$/gm, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/^#{1,6}\s.*$/gm, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/[*_`>]/g, "")
    .replace(/^\s*(tl;?dr|faq)s?:?\s*$/gim, " ");
}

export function words(text: string): string[] {
  return text.match(/[A-Za-z0-9][A-Za-z0-9'’-]*/g) ?? [];
}

export function sentences(text: string): string[] {
  // List items and paragraphs without end punctuation still count as sentences.
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => words(s).length > 0);
}

export function syllables(word: string): number {
  let w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|[^laeiouy]ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const groups = w.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups?.length ?? 1);
}

/** Flesch-Kincaid grade level. */
export function readingGrade(prose: string): number {
  const ws = words(prose);
  const ss = sentences(prose);
  if (ws.length < 30 || ss.length === 0) return 0;
  const syl = ws.reduce((n, w) => n + syllables(w), 0);
  const grade = 0.39 * (ws.length / ss.length) + 11.8 * (syl / ws.length) - 15.59;
  return Math.round(grade * 10) / 10;
}

function normalize(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** True when every meaningful word of the keyword appears in the text (order-free, handles light plurals). */
export function containsKeyword(text: string, keyword: string): boolean {
  const hay = ` ${normalize(text)} `;
  const stop = new Set(["a", "an", "the", "for", "to", "of", "in", "on", "and", "or", "with", "how", "what", "is"]);
  const parts = normalize(keyword)
    .split(" ")
    .filter((p) => p && !stop.has(p));
  if (parts.length === 0) return true;
  return parts.every((p) => {
    const stem = p.replace(/(es|s)$/, "");
    return hay.includes(` ${p} `) || hay.includes(` ${stem} `) || hay.includes(` ${stem}s `) || hay.includes(` ${stem}es `);
  });
}

export function links(md: string): { text: string; href: string }[] {
  const out: { text: string; href: string }[] = [];
  const re = /(?<!!)\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let m;
  while ((m = re.exec(md))) out.push({ text: m[1], href: m[2] });
  return out;
}

const hostName = (url: string): string | null => {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
};

/** True when the brief limits external links to a list ("only the nine competitor URLs as external links"). */
export const BRIEF_LIMITS_EXTERNAL_LINKS = /\bonly\b[^.\n]{0,100}external links?|external links?[^.\n]{0,80}\bonly\b/i;

/** The hosts an article may link to: every URL in the brief plus the extra URLs (competitors, official pages). Undefined when the brief sets no limit. */
export function externalLinkAllowlist(brief: string, extraUrls: string[]): string[] | undefined {
  if (!BRIEF_LIMITS_EXTERNAL_LINKS.test(brief)) return undefined;
  const urls = [...(brief.match(/https?:\/\/[^\s)\]>,"'`]+/g) ?? []), ...extraUrls];
  return [...new Set(urls.map(hostName).filter((h): h is string => Boolean(h)))];
}

/** Links to a site that is not the article's own site and not on the allowlist. */
export function disallowedExternalLinks(md: string, allowedHosts: string[], siteUrl: string): { text: string; href: string }[] {
  const own = hostName(siteUrl);
  return links(md).filter((l) => {
    const h = /^https?:\/\//i.test(l.href) ? hostName(l.href) : null;
    if (!h || h === own) return false;
    return !allowedHosts.some((a) => h === a || h.endsWith(`.${a}`));
  });
}

/** Shows where each over-long paragraph is (its start and end) and a sentence to start the second paragraph with, so it can be found and split. */
export function longParagraphDetail(paras: string[]): string {
  const shown = paras.slice(0, 3).map((p, i) => {
    const raw = p.replace(/\s+/g, " ").trim().split(" ");
    const count = words(p).length;
    const clip = (n: number, fromEnd = false) => (fromEnd ? raw.slice(-n) : raw.slice(0, n)).join(" ");
    const text = raw.length <= 40 ? raw.join(" ") : `${clip(20)} ... ${clip(8, true)}`;
    const sents = sentences(p);
    const half = sents.length > 1 ? sents.slice(0, Math.ceil(sents.length / 2)).join(" ").split(/\s+/).length : 0;
    let cut = "";
    if (sents.length > 1) {
      let n = 0;
      let at = 0;
      for (let k = 0; k < sents.length; k++) {
        if (n >= half) {
          at = k;
          break;
        }
        n += words(sents[k]).length;
      }
      cut = at > 0 ? ` Start a new paragraph at: "${sents[at].split(/\s+/).slice(0, 10).join(" ")}..."` : "";
    }
    return `${paras.length > 1 ? `(${i + 1}) ` : ""}${count} words: "${text}".${cut}`;
  });
  const more = paras.length > 3 ? ` And ${paras.length - 3} more.` : "";
  return `${paras.length === 1 ? "1 paragraph has" : `${paras.length} paragraphs have`} more than ${PARAGRAPH_MAX_WORDS} words. ${shown.join(" ")}${more}`;
}

/** A heading or bold label that starts an internal "Writer notes" section inside the article body. */
export const WRITER_NOTES_HEADING = /^(#{1,4}\s*|>?\s*\*\*)\s*writer'?s?\s+notes?\b/im;

export function images(md: string): { alt: string; src: string }[] {
  const out: { alt: string; src: string }[] = [];
  const re = /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let m;
  while ((m = re.exec(md))) out.push({ alt: m[1], src: m[2] });
  return out;
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function sameUrl(a: string, b: string, siteHost: string | null) {
  const norm = (u: string) => {
    try {
      const x = new URL(u, siteHost ? `https://${siteHost}` : undefined);
      return `${x.hostname.replace(/^www\./, "")}${x.pathname.replace(/\/+$/, "")}`;
    } catch {
      return u.replace(/\/+$/, "");
    }
  };
  return norm(a) === norm(b);
}

export function runChecks(input: CheckInput, rules: CheckRules): { checks: CheckResult[]; readingGrade: number; wordCount: number } {
  const checks: CheckResult[] = [];
  const keepTitle = input.protectTitle ?? input.isRefresh;
  const add = (id: string, label: string, passed: boolean, critical: boolean, detail: string) =>
    checks.push({ id, label, passed, critical, detail });

  const md = input.bodyMarkdown;
  const prose = proseFromMarkdown(md);
  const wordCount = words(prose).length;
  const grade = readingGrade(prose);
  const siteHost = hostOf(rules.siteUrl);

  add(
    "reading_grade",
    "Reading level",
    grade <= rules.maxReadingGrade,
    true,
    `Flesch-Kincaid grade ${grade} (target ${rules.maxReadingGrade} or lower). Use shorter sentences and shorter words.`,
  );

  const sents = sentences(prose);
  const longSents = sents.filter((s) => words(s).length > SENTENCE_MAX_WORDS);
  add(
    "long_sentences",
    "Long sentences",
    longSents.length <= Math.max(2, sents.length * 0.05),
    false,
    longSents.length
      ? `${longSents.length} sentences have more than ${SENTENCE_MAX_WORDS} words. First: "${longSents[0].slice(0, 140)}..."`
      : "No sentence has more than 25 words.",
  );

  const paragraphs = md
    .split(/\n\s*\n/)
    .map((p) =>
      p
        .split("\n")
        .filter((l) => !/^\s*#/.test(l))
        .join("\n")
        .trim(),
    )
    .filter((p) => p && !/^\s*(!|\||[-*+]\s|\d+\.\s|```)/.test(p));
  const longParas = paragraphs.filter((p) => words(p).length > PARAGRAPH_MAX_WORDS);
  add(
    "long_paragraphs",
    "Short paragraphs",
    longParas.length === 0,
    false,
    longParas.length ? longParagraphDetail(longParas) : "All paragraphs are short.",
  );

  if (rules.allowedExternalHosts) {
    const bad = disallowedExternalLinks(md, rules.allowedExternalHosts, rules.siteUrl);
    add(
      "external_links_allowed",
      "External links are on the brief's list",
      bad.length === 0,
      true,
      bad.length
        ? `The brief limits external links to a list, but these are not on it: ${[...new Set(bad.map((b) => b.href))].slice(0, 5).join(", ")}. Write the names as plain text.`
        : "All external links are on the brief's list.",
    );
  }

  add(
    "no_writer_notes",
    "No writer notes in the article",
    !WRITER_NOTES_HEADING.test(md),
    true,
    WRITER_NOTES_HEADING.test(md) ? 'The body has a "Writer notes" section. Internal notes must not be published. Remove it.' : "No internal notes in the body.",
  );

  // A kept live title is not ours to change, so a dash in it is not counted. Otherwise the dash rule and the "keep the title" rule fight forever.
  const all = `${keepTitle ? "" : `${input.title}\n${input.metaTitle}\n`}${input.metaDescription}\n${md}`;
  if (rules.banEmDash) {
    const dashes = (all.match(/—|\s–\s/g) ?? []).length;
    add("em_dash", "No em dashes", dashes === 0, true, dashes ? `${dashes} em/en dashes found. Use a period, comma or colon.` : "None found.");
  }

  const lower = all.toLowerCase();
  const found = rules.bannedPhrases.filter((p) => p && lower.includes(p.toLowerCase()));
  add(
    "banned_phrases",
    "No AI-slop phrases",
    found.length === 0,
    true,
    found.length ? `Found: ${found.map((f) => `"${f}"`).join(", ")}` : "None found.",
  );

  add(
    "keyword_title",
    "Keyword in title",
    keepTitle || containsKeyword(input.title, input.keyword),
    !keepTitle,
    keepTitle ? "Refresh: the title is kept (no search data yet, or enough search traffic to protect it)." : `Title must contain "${input.keyword}".`,
  );

  // The H1 leads with the keyword; how-to articles use "How to ...: A Step-by-Step Guide" style titles.
  if (!keepTitle) {
    const pos = keywordPosition(input.title, input.keyword);
    const howToOk = !input.isHowTo || /^how to\b/i.test(input.title.trim());
    const base = input.keyword.replace(/^how to /i, "");
    add(
      "title_seo",
      "Title leads with the keyword",
      pos >= 0 && pos <= TITLE_KEYWORD_MAX_POSITION && howToOk && input.title.length <= TITLE_MAX_CHARS,
      true,
      !howToOk
        ? `How-to article: start the title with "How to", for example "How to ${base}: A Step-by-Step Guide".`
        : pos < 0 || pos > TITLE_KEYWORD_MAX_POSITION
          ? `Put the keyword near the start of the title (it is now at word ${pos + 1}).`
          : input.title.length > TITLE_MAX_CHARS
            ? (() => {
                const head = input.title.split(/[,:(]| and /i)[0].trim();
                const suggestion = `${head}: A Step-by-Step Guide`.length <= TITLE_MAX_CHARS && input.isHowTo ? `${head}: A Step-by-Step Guide` : head;
                return `Title is ${input.title.length} characters. Keep it to ${TITLE_MAX_CHARS} or fewer: cut the extra clause (for example "${suggestion}").`;
              })()
            : "The title leads with the keyword.",
    );
    const metaOk = containsKeyword(input.metaTitle, input.keyword) && containsKeyword(input.metaDescription, input.keyword);
    add("meta_keyword", "Keyword in meta title and description", metaOk, true, `Both the meta title and the meta description must contain "${input.keyword}".`);
  }

  const first100 = words(prose).slice(0, KEYWORD_EARLY_WORDS).join(" ");
  add("keyword_intro", `Keyword in first ${KEYWORD_EARLY_WORDS} words`, containsKeyword(first100, input.keyword), false, `Mention "${input.keyword}" early, where natural.`);

  // A kept title (refresh with no data or with traffic) keeps its meta title too, so its length is not checked.
  add(
    "meta_title",
    "Meta title",
    keepTitle || (input.metaTitle.length > 0 && input.metaTitle.length <= META_TITLE_MAX_CHARS),
    false,
    keepTitle ? "Kept with the title (refresh)." : `${input.metaTitle.length} characters (aim for ${META_TITLE_MAX_CHARS} or fewer).`,
  );
  add(
    "meta_description",
    "Meta description",
    input.metaDescription.length >= META_DESCRIPTION_MIN_CHARS && input.metaDescription.length <= META_DESCRIPTION_MAX_CHARS,
    false,
    `${input.metaDescription.length} characters (aim for ${META_DESCRIPTION_MIN_CHARS} to ${META_DESCRIPTION_MAX_CHARS}).`,
  );

  const head = md.slice(0, Math.max(1200, Math.floor(md.length * 0.2)));
  // Pages (addresses outside /blog/) are not articles, so no TL;DR or FAQ is checked.
  if (!input.isPage) {
    add("tldr", "TL;DR near the top", /tl;?dr/i.test(head), true, "Add a TL;DR section at the top of the article.");
    add("faq", "FAQ section", /^#{2,3}\s.*(faq|frequently asked)/im.test(md), false, "Add an FAQ section that matches search questions.");
  }

  const h2 = (md.match(/^##\s/gm) ?? []).length;
  add("headings", "Scannable headings", h2 >= 3, false, `${h2} H2 headings (want 3 or more).`);
  add("no_h1", "No extra H1", !/^#\s/m.test(md), false, "The title is the H1. Do not add another H1 in the body.");

  add("word_count", "Enough depth", wordCount >= rules.minWords, true, `${wordCount} words (minimum ${rules.minWords}).`);
  add("word_max", "Not too long", wordCount <= ARTICLE_MAX_WORDS, true, `${wordCount} words (maximum ${ARTICLE_MAX_WORDS}). Cut repeated and less useful sections.`);

  const bodyImgs = images(md);
  const coverImgs = (input.coverImages ?? []).filter((c) => !bodyImgs.some((i) => i.src === `asset:${c.assetId}`)).map((c) => ({ alt: c.alt, src: `asset:${c.assetId}`, chosen: Boolean(c.chosen) }));
  const imgs = [...bodyImgs, ...coverImgs];
  // Every article needs a cover image at the top (the page's own, or a generated one).
  const hasCover = (input.coverImages ?? []).length >= 1;
  add("cover", "Cover image", hasCover, true, hasCover ? "The article has a cover image." : "The article has no cover image. Make one from the title, or keep the image the page already shows.");
  add(
    "images",
    "Images",
    imgs.length >= rules.minImages,
    rules.imagesCritical,
    `${imgs.length} images (minimum ${rules.minImages}).${rules.imagesCritical ? "" : " Screenshots are off or not set up, so this is a warning only."}`,
  );
  const noAlt = imgs.filter((i) => i.alt.trim().length < 5);
  add("image_alt", "Image alt text", noAlt.length === 0, true, noAlt.length ? `${noAlt.length} images have no useful alt text.` : "All images have alt text.");

  const ls = links(md);
  if (rules.ctaUrls.length) {
    const hasCta = ls.some((l) => rules.ctaUrls.some((c) => sameUrl(l.href, c, siteHost)));
    add("cta", "Call to action", hasCta, true, hasCta ? "Links to a conversion page." : `Link to one of: ${rules.ctaUrls.join(", ")}`);
  }
  const internal = ls.filter((l) => l.href.startsWith("/") || (siteHost && hostOf(l.href) === siteHost));
  add("internal_links", "Internal links", internal.length >= 2, false, `${internal.length} internal links (want 2 or more).`);

  const placeholders = ls.filter((l) => /^(#|todo|tbd|url|link)$/i.test(l.href) || /example\.(com|org)|your-?(site|domain)|placeholder/i.test(l.href));
  add(
    "placeholder_links",
    "No placeholder links",
    placeholders.length === 0,
    true,
    placeholders.length ? `Placeholder links: ${placeholders.map((p) => p.href).join(", ")}` : "No placeholder links.",
  );

  const fillers = [
    ...(md.match(/\[(?:publish|insert|add|date|month|year|todo|tbd|tk|placeholder|screenshot|image|link|url|company|name)\b[^\]\n]{0,60}\](?!\()/gi) ?? []),
    ...(md.match(/<!--[\s\S]*?-->/g) ?? []).map((c) => c.slice(0, 40)),
  ];
  add(
    "placeholder_text",
    "No placeholder text",
    fillers.length === 0,
    true,
    fillers.length ? `Replace: ${fillers.slice(0, 5).join(", ")}` : "No placeholders.",
  );

  // One canonical domain for every internal link (no www / non-www mix).
  if (siteHost) {
    const canonical = new URL(rules.siteUrl).hostname.toLowerCase();
    const hostname = (u: string) => {
      try {
        return new URL(u).hostname.toLowerCase();
      } catch {
        return "";
      }
    };
    const wrongHost = ls.filter((l) => {
      const h = hostname(l.href);
      return h && h.replace(/^www\./, "") === siteHost && h !== canonical;
    });
    add(
      "canonical_host",
      "One domain for internal links",
      wrongHost.length === 0,
      true,
      wrongHost.length ? `Use ${canonical}, not: ${[...new Set(wrongHost.map((l) => hostname(l.href)))].join(", ")}` : `All internal links use ${canonical}.`,
    );
  }

  // Privacy, security and data-handling claims must link to the business's own documentation.
  const docPrefixes = (rules.docUrls ?? []).map((u) => u.replace(/\/+$/, ""));
  const unsourced = paragraphs.filter((p) => {
    if (!SENSITIVE.test(proseFromMarkdown(p))) return false;
    return !links(p).some((l) => l.href.startsWith("/") || (siteHost && hostOf(l.href) === siteHost) || docPrefixes.some((d) => l.href.startsWith(d)));
  });
  add(
    "claims_sourced",
    "Privacy and data claims link to your docs",
    unsourced.length === 0,
    true,
    unsourced.length
      ? `${unsourced.length} paragraph(s) make privacy, security or data-handling claims with no link to your own page. First: "${proseFromMarkdown(unsourced[0]).trim().slice(0, 140)}..."`
      : "Every privacy, security and data claim links to your documentation.",
  );

  // Product numbers (prices, limits, trial length) must match the approved facts.
  if (rules.approvedFacts?.trim()) {
    const facts = new Set((rules.approvedFacts.match(PRODUCT_NUMBER) ?? []).map(normNumber));
    const bad = new Set<string>();
    for (const sent of sentences(proseFromMarkdown(md))) {
      if (!PRODUCT_CONTEXT.test(sent)) continue;
      for (const n of sent.match(PRODUCT_NUMBER) ?? []) if (!facts.has(normNumber(n))) bad.add(n.trim());
    }
    add(
      "product_numbers",
      "Product numbers match the approved facts",
      bad.size === 0,
      true,
      bad.size
        ? `Not in the approved facts: ${[...bad].slice(0, 6).join(", ")}. Use the exact approved numbers, or update the facts in Settings if the product changed.`
        : "All product numbers match the approved facts.",
    );
  }

  // Answer-first sections (AEO): each H2 opens with a short, direct answer.
  const sections = md
    .split(/^##\s+/m)
    .slice(1)
    .filter((sec) => !/^(tl;?dr|faq|frequently asked)/i.test(sec));
  const slow = sections.filter((sec) => {
    const first = sec
      .split("\n")
      .slice(1)
      .join("\n")
      .split(/\n\s*\n/)
      .map((x) => x.trim())
      .find((x) => x && !/^(#|!|\||[-*+]\s|\d+\.\s|```)/.test(x));
    return !first || words(first).length > OPENER_MAX_WORDS;
  });
  add(
    "answer_first",
    "Each section answers first",
    slow.length <= Math.floor(sections.length / 4),
    false,
    slow.length
      ? `${slow.length} of ${sections.length} sections do not open with a short answer (60 words or fewer): ${slow
          .slice(0, 3)
          .map((x) => `"${x.split("\n")[0].slice(0, 50)}"`)
          .join(", ")}`
      : "Every section opens with a direct answer.",
  );

  // Real product screenshots: when the team has approved images, product articles must use one.
  if (rules.libraryAssetIds?.length && rules.productName) {
    const escaped = rules.productName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const nameCount = (prose.match(new RegExp(escaped, "gi")) ?? []).length;
    if (nameCount >= 2) {
      // An automatic title cover does not count as a product screenshot. A cover a person picked from the library does.
      const usesLibrary = [...bodyImgs, ...coverImgs.filter((c) => c.chosen)].some((i) => rules.libraryAssetIds!.some((id) => i.src === `asset:${id}`));
      add(
        "product_image",
        "Uses an approved product screenshot",
        usesLibrary,
        true,
        usesLibrary ? "Uses a product screenshot from the image library." : "The article is about the product but uses no image from the approved product image library.",
      );
    }
  }

  const leaders = paragraphs.map((p) => words(p)[0]?.toLowerCase()).filter(Boolean) as string[];
  const counts = new Map<string, number>();
  for (const w of leaders) counts.set(w, (counts.get(w) ?? 0) + 1);
  const [topWord, topCount] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
  add(
    "varied_starts",
    "Varied paragraph starts",
    leaders.length < 8 || topCount / leaders.length < 0.25,
    false,
    topCount ? `"${topWord}" starts ${topCount} of ${leaders.length} paragraphs.` : "OK",
  );

  return { checks, readingGrade: grade, wordCount };
}

/** Product numbers (prices, limits, trial length) in a text that are not in the approved facts. */
export function productNumberViolations(text: string, approvedFacts: string): string[] {
  if (!approvedFacts.trim()) return [];
  const facts = new Set((approvedFacts.match(PRODUCT_NUMBER) ?? []).map(normNumber));
  const bad = new Set<string>();
  for (const sent of sentences(text)) {
    if (!PRODUCT_CONTEXT.test(sent)) continue;
    for (const n of sent.match(PRODUCT_NUMBER) ?? []) if (!facts.has(normNumber(n))) bad.add(n.trim());
  }
  return [...bad];
}
