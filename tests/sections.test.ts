import { applySections, findSectionsFor, joinSections, parseSectionAnswer, splitSections } from "@/lib/agents/sections";

const body = ["Intro paragraph with the answer.", "", "## Pricing", "Plans start at $0.", "", "## Setup steps", "1. Connect Search Console.", "", "## FAQ-free closing", "Thanks for reading.", ""].join("\n");

describe("splitSections / joinSections", () => {
  it("keeps the intro and every H2, and joins back to the same text", () => {
    const sections = splitSections(body);
    expect(sections).toHaveLength(4);
    expect(sections[0].heading).toBe("");
    expect(sections[1].heading).toBe("## Pricing");
    expect(joinSections(sections).replace(/\s+/g, " ").trim()).toBe(body.replace(/\s+/g, " ").trim());
  });
});

describe("findSectionsFor", () => {
  const sections = splitSections(body);
  it("maps a QA fix that names one section to that section", () => {
    expect(findSectionsFor(sections, ["Pricing: the plan names are unclear."])).toEqual([1]);
  });
  it("maps fixes naming two sections to both", () => {
    expect(findSectionsFor(sections, ["Setup steps are too long.", "Pricing needs a clearer answer."])).toEqual([1, 2]);
  });
  it("returns null for meta or title fixes (full rewrite)", () => {
    expect(findSectionsFor(sections, ["Update the meta description."])).toBeNull();
    expect(findSectionsFor(sections, ["Pricing and the title need work."])).toBeNull();
  });
  it("returns null when no section is named or there are no fixes", () => {
    expect(findSectionsFor(sections, ["The reading level is too high."])).toBeNull();
    expect(findSectionsFor(sections, [])).toBeNull();
  });
});

describe("applySections", () => {
  const sections = splitSections(body);
  const parsed = parseSectionAnswer(["<section>", "## Pricing", "Plans start at $0 with a free plan of 10 prompts.", "</section>"].join("\n"));
  it("replaces only the targeted section", () => {
    const next = applySections(sections, [1], parsed);
    expect(next).not.toBeNull();
    const text = joinSections(next!);
    expect(text).toMatch(/free plan of 10 prompts/);
    expect(text).toMatch(/Connect Search Console/);
  });
  it("rejects an answer whose heading does not match", () => {
    expect(applySections(sections, [1], parseSectionAnswer("<section>\n## Other heading\nText\n</section>"))).toBeNull();
  });
  it("rejects an answer that is missing a targeted section", () => {
    expect(applySections(sections, [1, 2], parsed)).toBeNull();
  });
});

import { applyPatch, parsePatchAnswer, patchSize } from "@/lib/agents/sections";

describe("patches", () => {
  const sections = splitSections(body);
  const answer = [
    'Here are the edits.',
    '<add after="TOP">',
    "## TL;DR",
    "- Plans start at $0.",
    "</add>",
    "<section>",
    "## Pricing",
    "Plans start at $0. See [pricing](https://acme.test/pricing).",
    "</section>",
    '<add after="END">',
    "## FAQ",
    "### What does it cost?",
    "Plans start at $0.",
    "</add>",
    '<meta>{"metaDescription":"A new description."}</meta>',
  ].join("\n");

  it("reads changed sections, new sections and changed meta", () => {
    const p = parsePatchAnswer(answer);
    expect(p.replace.map((r) => r.heading)).toEqual(["## Pricing"]);
    expect(p.add.map((a) => a.after)).toEqual(["TOP", "END"]);
    expect(p.meta).toEqual({ metaDescription: "A new description." });
    expect(patchSize(p)).toBe(4);
  });

  it("puts the TL;DR after the intro, the FAQ at the end, and leaves untouched sections exactly as they were", () => {
    const next = applyPatch(sections, parsePatchAnswer(answer))!;
    const text = joinSections(next);
    const heads = next.map((s) => s.heading);
    expect(heads).toEqual(["", "## TL;DR", "## Pricing", "## Setup steps", "## FAQ-free closing", "## FAQ"]);
    expect(next.find((s) => s.heading === "## Setup steps")!.text).toBe(sections[2].text);
    expect(next.find((s) => s.heading === "## FAQ-free closing")!.text).toBe(sections[3].text);
    expect(text).toMatch(/See \[pricing\]/);
  });

  it("does not add a section the draft already has", () => {
    const next = applyPatch(sections, parsePatchAnswer('<add after="END">\n## Pricing\nDuplicate.\n</add>'))!;
    expect(next).toHaveLength(sections.length);
  });

  it("returns null when a rewritten section is not in the draft, or an added one has no H2", () => {
    expect(applyPatch(sections, parsePatchAnswer("<section>\n## Not there\nText.\n</section>"))).toBeNull();
    expect(applyPatch(sections, parsePatchAnswer('<add after="END">\nNo heading here.\n</add>'))).toBeNull();
  });

  it("rewrites the text before the first heading with <intro>", () => {
    const next = applyPatch(sections, parsePatchAnswer("<intro>\nA shorter intro.\n</intro>"))!;
    expect(next[0].text).toBe("A shorter intro.\n");
    expect(next.slice(1)).toEqual(sections.slice(1));
  });

  it("an answer with no edits has size zero", () => {
    expect(patchSize(parsePatchAnswer("Looks fine."))).toBe(0);
  });
});
