import { PAGE_RULE, WRITER_OUTPUT, WRITER_SYSTEM, qaSystemFor, QA_SYSTEM, writerOutputFor, writerSystemFor } from "@/lib/agents/prompts";

describe("page rule overrides the article prompts for non-blog addresses", () => {
  it("puts the page rule first in the writer system prompt for a page, and leaves the article prompt alone for a blog post", () => {
    expect(writerSystemFor(true).startsWith(PAGE_RULE)).toBe(true);
    expect(writerSystemFor(true)).toContain(WRITER_SYSTEM);
    expect(writerSystemFor(false)).toBe(WRITER_SYSTEM);
  });

  it("uses a page output format with no FAQ and no TL;DR for a page", () => {
    const page = writerOutputFor(true);
    expect(page).toContain('"faq": []');
    expect(page).toContain('"schemaType": "WebPage"');
    expect(page).not.toMatch(/starting with ## TL;DR/);
    expect(writerOutputFor(false)).toBe(WRITER_OUTPUT);
  });

  it("puts the page rule first in the QA system prompt for a page, and keeps the article QA prompt for a blog post", () => {
    expect(qaSystemFor(true)).toContain("this ticket is a PAGE");
    expect(qaSystemFor(true)).toContain(QA_SYSTEM);
    expect(qaSystemFor(false)).toBe(QA_SYSTEM);
  });
});
