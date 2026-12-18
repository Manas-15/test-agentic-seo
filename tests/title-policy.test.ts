import { keepsTitle } from "@/lib/agents/content-context";
import { runChecks, type CheckRules } from "@/lib/qa/checks";

// Title rule for refreshes: keep the title unless the page's own search data shows little traffic.

describe("keepsTitle", () => {
  it("keeps the title of a refresh with no search data yet", () => {
    expect(keepsTitle(true, null)).toBe(true);
  });
  it("keeps the title of a refresh with any clicks or impressions", () => {
    expect(keepsTitle(true, { clicks: 50, impressions: 400 })).toBe(true);
    expect(keepsTitle(true, { clicks: 0, impressions: 300 })).toBe(true);
    expect(keepsTitle(true, { clicks: 1, impressions: 0 })).toBe(true);
  });
  it("allows a title change for a refresh with no clicks or impressions", () => {
    expect(keepsTitle(true, { clicks: 0, impressions: 0 })).toBe(false);
  });
  it("never keeps a title for a new page", () => {
    expect(keepsTitle(false, null)).toBe(false);
    expect(keepsTitle(false, { clicks: 500, impressions: 900 })).toBe(false);
  });
});

describe("title checks follow the keep rule", () => {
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
  const input = {
    title: "What Is Generative Engine Optimization (GEO)? The 2026 Guide · AgenticSEO",
    metaTitle: "What is generative engine optimization",
    metaDescription: "Learn what generative engine optimization is and how AI answers pick sources for your brand.",
    bodyMarkdown: "## TL;DR\nGEO gets your brand named in AI answers.\n\n## Steps\nMeasure it. Improve it.\n\n## More\nCheck again.",
    keyword: "what is generative engine optimization geo and how does it work",
    isRefresh: true,
  };

  it("passes keyword-in-title when the title is kept", () => {
    const r = runChecks({ ...input, protectTitle: true }, rules);
    expect(r.checks.find((c) => c.id === "keyword_title")!.passed).toBe(true);
    expect(r.checks.some((c) => c.id === "title_seo")).toBe(false);
  });

  it("fails keyword-in-title when the title may change", () => {
    const r = runChecks({ ...input, protectTitle: false }, rules);
    expect(r.checks.find((c) => c.id === "keyword_title")!.passed).toBe(false);
  });
});

import { briefLocksTitle, keepsTitleFor, titleFactErrorSaid } from "@/lib/agents/content-context";

describe("title with a wrong or invented claim", () => {
  const qa = "'Including an All-in-One Option' is an invented product claim that is not in the approved facts. Meta title: replace it.";
  it("is detected from QA text", () => {
    expect(titleFactErrorSaid([qa])).toBe(true);
    expect(titleFactErrorSaid(["Add two internal links to the guide."])).toBe(false);
  });
  it("is not kept by the traffic rule, so the writer can fix it", () => {
    expect(keepsTitleFor({ type: "refresh", brief: "Improve the intro." }, true, { clicks: 3, impressions: 0 }, true)).toBe(false);
    expect(keepsTitleFor({ type: "refresh", brief: "Improve the intro." }, true, { clicks: 80, impressions: 900 }, false)).toBe(true);
  });
});

describe("keepsTitleFor: the brief is the contract", () => {
  const lock = "Add two links. No title or meta changes. Links only.";
  it("keeps the title of a links-only ticket even when the page has little traffic", () => {
    expect(keepsTitleFor({ type: "internal_links", brief: "Add links." }, true, { clicks: 3, impressions: 0 })).toBe(true);
    expect(keepsTitleFor({ type: "snippet", brief: "" }, true, { clicks: 0, impressions: 0 })).toBe(true);
  });
  it("does not keep the title because the brief says it is locked: the writer may change it", () => {
    expect(briefLocksTitle(lock)).toBe(true);
    expect(keepsTitleFor({ type: "refresh", brief: lock }, true, { clicks: 0, impressions: 0 })).toBe(false);
  });
  it("falls back to the traffic rule for an ordinary refresh", () => {
    expect(briefLocksTitle("Improve the intro and add an FAQ.")).toBe(false);
    expect(keepsTitleFor({ type: "refresh", brief: "Improve the intro." }, true, { clicks: 0, impressions: 0 })).toBe(false);
    expect(keepsTitleFor({ type: "refresh", brief: "Improve the intro." }, true, { clicks: 80, impressions: 900 })).toBe(true);
  });
  it("never keeps the title of a new article", () => {
    expect(keepsTitleFor({ type: "new_content", brief: lock }, false, null)).toBe(false);
  });
});

import { qaSaysTitleLocked } from "@/lib/agents/content-context";
describe("lock wording", () => {
  it("recognises the ways a brief or QA text says the title is locked", () => {
    expect(briefLocksTitle("Use the locked title and meta description from the live page.")).toBe(true);
    expect(briefLocksTitle("The title is locked. Add depth only.")).toBe(true);
    expect(qaSaysTitleLocked(["The code's title and meta keyword failures are overridden by the locked-title rule."])).toBe(true);
    expect(qaSaysTitleLocked(["Keep the brief's required wording for the locked title, meta title and the Article headline."])).toBe(true);
  });
  it("does not lock an ordinary refresh", () => {
    expect(briefLocksTitle("Improve the intro and add an FAQ. Title should be clear.")).toBe(false);
    expect(qaSaysTitleLocked(["Put the keyword near the start of the title."])).toBe(false);
  });
  it("an earlier QA lock no longer keeps the title: the writer may change it", () =>
    expect(keepsTitleFor({ type: "refresh", brief: "Improve the intro." }, true, { clicks: 3, impressions: 0 }, true)).toBe(false));
});
