import { BRIEF_SYSTEM, WRITER_OUTPUT, WRITER_SYSTEM } from "@/lib/agents/prompts";
import { ARTICLE_MAX_WORDS, META_DESCRIPTION_MAX_CHARS, META_DESCRIPTION_MIN_CHARS, META_TITLE_MAX_CHARS, PARAGRAPH_MAX_WORDS, TITLE_MAX_CHARS } from "@/lib/qa/limits";
import { runChecks, type CheckRules } from "@/lib/qa/checks";

// The writer's instructions and the QA checks must state the same limits.

const rules: CheckRules = {
  maxReadingGrade: 12,
  banEmDash: false,
  bannedPhrases: [],
  minWords: 5,
  minImages: 0,
  imagesCritical: false,
  ctaUrls: [],
  siteUrl: "https://acme.test",
};

const base = {
  title: "Payroll Software for Small Business: A Simple Guide",
  metaTitle: "Payroll software for small business",
  metaDescription: "x".repeat(140),
  bodyMarkdown: "## TL;DR\nPayroll software for small business is simple.\n\n## Steps\nSet pay. Run it.\n\n## More\nCheck it.",
  keyword: "payroll software for small business",
  isRefresh: false,
};

const check = (id: string, input: Partial<typeof base> & { protectTitle?: boolean }) =>
  runChecks({ ...base, ...input }, rules).checks.find((c) => c.id === id)!;

describe("writer instructions match the QA checks", () => {
  it("the writer is told the same title limit that QA checks", () => {
    expect(WRITER_SYSTEM).toContain(`${TITLE_MAX_CHARS} characters or fewer`);
    const atLimit = "Payroll software for small business: " + "a".repeat(TITLE_MAX_CHARS - "Payroll software for small business: ".length);
    expect(atLimit.length).toBe(TITLE_MAX_CHARS);
    expect(check("title_seo", { title: atLimit }).passed).toBe(true);
    expect(check("title_seo", { title: atLimit + "b" }).passed).toBe(false);
  });

  it("the writer is told the same meta title and meta description limits", () => {
    expect(WRITER_SYSTEM).toContain(`${META_TITLE_MAX_CHARS} characters or fewer`);
    expect(WRITER_SYSTEM).toContain(`${META_DESCRIPTION_MIN_CHARS}-${META_DESCRIPTION_MAX_CHARS} characters`);
    expect(WRITER_OUTPUT).toContain(`"max ${META_TITLE_MAX_CHARS} chars"`);
  });

  it("QA passes a meta description exactly at each limit and fails one past it", () => {
    expect(check("meta_description", { metaDescription: "x".repeat(META_DESCRIPTION_MIN_CHARS) }).passed).toBe(true);
    expect(check("meta_description", { metaDescription: "x".repeat(META_DESCRIPTION_MAX_CHARS) }).passed).toBe(true);
    expect(check("meta_description", { metaDescription: "x".repeat(META_DESCRIPTION_MAX_CHARS + 1) }).passed).toBe(false);
  });

  it("QA does not fail a kept title's longer meta title (the title policy keeps it)", () => {
    const kept = check("meta_title", { metaTitle: "x".repeat(META_TITLE_MAX_CHARS + 13), isRefresh: true, protectTitle: true });
    expect(kept.passed).toBe(true);
    const changed = check("meta_title", { metaTitle: "x".repeat(META_TITLE_MAX_CHARS + 13), isRefresh: false });
    expect(changed.passed).toBe(false);
  });

  it("QA fails an article over the maximum word count, and passes one at the maximum", () => {
    const words = (n: number) => Array.from({ length: n }, () => "word").join(" ");
    const at = check("word_max", { bodyMarkdown: `## TL;DR\n${words(ARTICLE_MAX_WORDS)}` });
    expect(at.passed).toBe(true);
    const over = check("word_max", { bodyMarkdown: `## TL;DR\n${words(ARTICLE_MAX_WORDS + 1)}` });
    expect(over.passed).toBe(false);
    expect(over.critical).toBe(true);
  });

  it("the brief writer is given the same numbers", () => {
    expect(BRIEF_SYSTEM).toContain(`Title: ${TITLE_MAX_CHARS} characters or fewer.`);
    expect(BRIEF_SYSTEM).toContain(`Meta title: ${META_TITLE_MAX_CHARS} characters or fewer.`);
    expect(BRIEF_SYSTEM).toContain(`Meta description: ${META_DESCRIPTION_MIN_CHARS}-${META_DESCRIPTION_MAX_CHARS} characters.`);
    expect(BRIEF_SYSTEM).toContain(`Article length: no more than ${ARTICLE_MAX_WORDS} words.`);
  });

  it("the writer is told the paragraph limit that QA checks", () => {
    expect(WRITER_SYSTEM).toContain(`no more than ${PARAGRAPH_MAX_WORDS} words each`);
    expect(BRIEF_SYSTEM).toContain(`Paragraphs: no more than ${PARAGRAPH_MAX_WORDS} words.`);
  });

  it("the writer is told the word range and the third-party and list rules", () => {
    expect(WRITER_SYSTEM).toMatch(/publisher, year and study date are in the approved facts/);
    expect(WRITER_SYSTEM).toMatch(/exactly that many items/);
  });
});
