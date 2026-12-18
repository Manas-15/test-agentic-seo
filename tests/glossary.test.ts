import { BRIEF_SYSTEM, WRITER_SYSTEM } from "@/lib/agents/prompts";
import { FORBIDDEN_TERMS, GLOSSARY, glossaryText } from "@/lib/glossary";

// The shared glossary: one meaning per metric term, and the banned look-alike terms.

describe("glossary", () => {
  it("defines mention rate as runs that name OR cite the brand, over all runs", () => {
    const mr = GLOSSARY.find((g) => g.term === "Mention rate")!;
    expect(mr.meaning).toMatch(/names OR cites your brand/);
    expect(mr.meaning).toMatch(/divided by total runs/);
  });

  it("has exactly one entry per term", () => {
    const terms = GLOSSARY.map((g) => g.term);
    expect(new Set(terms).size).toBe(terms.length);
  });

  it("names share of voice and answer share as forbidden", () => {
    expect(FORBIDDEN_TERMS).toEqual(expect.arrayContaining(["share of voice", "answer share"]));
  });

  it("tells the writer to define only the terms the article uses", () => {
    expect(glossaryText()).toMatch(/Do not define terms the article does not use/);
  });

  it("the brief and writer name sample brands Brand A and forbid 'made up'", () => {
    expect(BRIEF_SYSTEM).toMatch(/"Brand A", "Brand B"/);
    expect(BRIEF_SYSTEM).toMatch(/Never call them "made up"/);
    expect(WRITER_SYSTEM).toMatch(/Never write "made up" or "fake"/);
  });

  it("the writer and brief use at most one secondary term per H2", () => {
    expect(WRITER_SYSTEM).toMatch(/at most one per H2/);
    expect(BRIEF_SYSTEM).toMatch(/Use at most one per H2/);
  });

  it("puts every term and the forbidden list into the brief text", () => {
    const text = glossaryText();
    expect(text).toMatch(/## Glossary/);
    for (const g of GLOSSARY) expect(text).toContain(`**${g.term}:**`);
    expect(text).toContain('"share of voice"');
  });
});
