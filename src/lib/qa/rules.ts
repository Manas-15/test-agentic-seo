import {
  ARTICLE_MAX_WORDS,
  KEYWORD_EARLY_WORDS,
  META_DESCRIPTION_MAX_CHARS,
  META_DESCRIPTION_MIN_CHARS,
  META_TITLE_MAX_CHARS,
  PARAGRAPH_MAX_WORDS,
  SENTENCE_MAX_WORDS,
  TITLE_KEYWORD_MAX_POSITION,
  TITLE_MAX_CHARS,
} from "./limits";

// Every rule QA applies, in plain words, in one place. The brief must restate each rule that applies to the ticket, and the
// writer must follow all of them. Ids match the checks in checks.ts; a test fails if a check has no rule here.

/** One rule per code check. The id is the check id in checks.ts. */
export const CODE_RULES: { id: string; rule: string }[] = [
  { id: "reading_grade", rule: "Reading level: short sentences and short words, at or below the site's reading-grade target." },
  { id: "long_sentences", rule: `Sentences: no more than ${SENTENCE_MAX_WORDS} words in most sentences.` },
  { id: "long_paragraphs", rule: `Paragraphs: no more than ${PARAGRAPH_MAX_WORDS} words each.` },
  { id: "em_dash", rule: "No em dashes (—) and no spaced en dashes. Use periods, commas or colons." },
  { id: "banned_phrases", rule: "No banned words or phrases from the business profile, and no stock AI phrases." },
  { id: "keyword_title", rule: "The title contains the primary keyword, unless the brief keeps the existing title." },
  {
    id: "title_seo",
    rule: `Title: the primary keyword within the first ${TITLE_KEYWORD_MAX_POSITION + 1} words, ${TITLE_MAX_CHARS} characters or fewer. How-to titles start with "How to".`,
  },
  { id: "meta_keyword", rule: "The meta title and the meta description both contain the primary keyword." },
  { id: "keyword_intro", rule: `The primary keyword appears in the first ${KEYWORD_EARLY_WORDS} words, where it reads naturally.` },
  { id: "meta_title", rule: `Meta title: ${META_TITLE_MAX_CHARS} characters or fewer, unless the brief keeps the existing one.` },
  {
    id: "meta_description",
    rule: `Meta description: ${META_DESCRIPTION_MIN_CHARS} to ${META_DESCRIPTION_MAX_CHARS} characters.`,
  },
  { id: "tldr", rule: 'A "## TL;DR" section near the top of the article.' },
  { id: "faq", rule: 'A "## FAQ" section with 3 to 6 questions and answers.' },
  { id: "headings", rule: "At least 3 H2 headings." },
  { id: "answer_first", rule: "Each H2 section opens with a short answer of 60 words or fewer, before any list or detail." },
  { id: "product_image", rule: "When the article is about the product and names it at least twice, use one of the approved product screenshots from the image library, with the asset syntax the writer is given." },
  { id: "varied_starts", rule: "Vary paragraph openings: no single opening word starts more than a quarter of the paragraphs." },
  { id: "external_links_allowed", rule: "When the brief limits external links to a list, link only to those sites. Write other names as plain text." },
  { id: "no_writer_notes", rule: "The article body has no \"Writer notes\" section or internal data. Notes go in the notes field." },
  { id: "no_h1", rule: "No H1 in the body. The title is the H1." },
  { id: "word_count", rule: "At least the minimum article length the brief states." },
  { id: "word_max", rule: `No more than ${ARTICLE_MAX_WORDS} words.` },
  { id: "images", rule: "Use the images the brief names, with the exact image syntax the writer is given." },
  { id: "cover", rule: "The article has a cover image: the page's own image when it has a Page to improve, otherwise a generated cover." },
  { id: "image_alt", rule: "Every image has descriptive alt text of at least 5 characters." },
  { id: "cta", rule: "A link to the conversion page the brief names." },
  { id: "internal_links", rule: "At least 2 internal links to real pages on the site." },
  { id: "placeholder_links", rule: "No placeholder links (#, todo, tbd, example.com)." },
  { id: "placeholder_text", rule: "No placeholder text such as [date], [insert ...] or HTML comments." },
  { id: "canonical_host", rule: "Every internal link uses the site's one canonical domain." },
  {
    id: "claims_sourced",
    rule: "Every privacy, security or data-handling claim links to the business's own documentation in the same paragraph.",
  },
  {
    id: "product_numbers",
    rule: "Every price, limit, trial length or plan number matches the approved product facts exactly. A number that is not in the facts is left out.",
  },
];

/** What the AI reviewer judges. These are not code checks, so the writer and brief must follow them as written rules. */
export const REVIEW_RULES: string[] = [
  "Intent: the first lines answer the search query the brief names.",
  "Accuracy: no figure, threshold, percentage or product rule that is not in the approved facts or the brief. Do not invent a rule to explain a result.",
  "Approved facts win: when the brief states a price, plan, limit, credit amount or other product fact that differs from the approved product facts, use the approved facts. The brief's figure is outdated, so do not repeat it. A price table on another page of the site does not override the approved facts.",
  "Sources: competitor information comes only from the competitor list in the brief. Competitor prices appear only if the brief gives them with their check date, and then they are marked with that date. Otherwise write 'check the vendor'.",
  "Third-party statistics: only with publisher, year and study date from the approved facts. Otherwise describe the finding in plain words.",
  "Existing ranking pages: keep the current title and meta title unless the brief says to change them. Any change is explained in the writer notes.",
  "Sample data: label it 'sample data' and name the sample brands Brand A and Brand B. A count in sample data must follow from a rate the article defines, not from an invented threshold.",
  "Missing facts: when a fact the article needs is not in the approved facts or the brief, leave that claim out. Never fill the gap from memory.",
  "Structure and voice: follow the outline and brand voice in the brief.",
];

/** The rules as one block of text, for the brief and the writer. */
export function qaRulesText(): string {
  return [
    "Code checks (each one is applied to the article):",
    ...CODE_RULES.map((r) => `- ${r.rule}`),
    "",
    "Reviewer rules (an AI reviewer scores the article against these):",
    ...REVIEW_RULES.map((r) => `- ${r}`),
  ].join("\n");
}
