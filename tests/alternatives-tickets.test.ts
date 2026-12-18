import { isBlogTicket, PHASE_1_MESSAGE } from "@/lib/blog-scope";
import { isPageUrl } from "@/lib/agents/content-context";
import { alternativesUrl, splitPicks } from "@/lib/agents/research";
import { comparisonRulesFor, COMPARISON_RULES } from "@/lib/agents/prompts";

const SITE = "https://wakeupsales.com";

describe("alternatives pages are articles, not page changes", () => {
  it("treats /alternatives/ addresses as articles", () => {
    expect(isPageUrl(`${SITE}/alternatives/jasper`)).toBe(false);
    expect(isBlogTicket("comparison", `${SITE}/alternatives/jasper`)).toBe(true);
    expect(isBlogTicket("refresh", `${SITE}/alternatives/jasper`)).toBe(true);
  });
  it("still blocks other pages, including look-alike paths", () => {
    expect(isPageUrl(`${SITE}/pricing`)).toBe(true);
    expect(isBlogTicket("refresh", `${SITE}/alternatives-guide`)).toBe(false);
    expect(isBlogTicket("comparison", `${SITE}/features/alternatives`)).toBe(false);
  });
  it("names both kinds in the message", () => {
    expect(PHASE_1_MESSAGE).toContain("alternatives pages");
  });
});

describe("alternatives tickets get their own address", () => {
  it("builds /alternatives/<slug> from the proposed slug, stripping a repeated prefix", () => {
    expect(alternativesUrl(SITE, { proposedSlug: "alternatives/Jasper AI", keyword: "jasper alternatives" })).toBe(`${SITE}/alternatives/jasper-ai`);
    expect(alternativesUrl(`${SITE}/`, { proposedSlug: null, keyword: "Notion vs Coda" })).toBe(`${SITE}/alternatives/notion-vs-coda`);
  });
});

describe("each run picks both blog articles and alternatives", () => {
  const opp = (type: string, n: number) => ({ type, n });
  const ranked = [
    opp("new_content", 1),
    opp("comparison", 2),
    opp("new_content", 3),
    opp("comparison", 4),
    opp("new_content", 5),
    opp("new_content", 6),
    opp("new_content", 7),
  ];

  it("picks about half alternatives and the rest articles", () => {
    const picked = splitPicks(ranked, 5);
    expect(picked).toHaveLength(5);
    expect(picked.filter((o) => o.type === "comparison")).toHaveLength(2);
    expect(picked.filter((o) => o.type === "new_content")).toHaveLength(3);
  });
  it("keeps at least one alternatives pick for a run of two or more", () => {
    expect(splitPicks(ranked, 2).map((o) => o.type)).toEqual(["new_content", "comparison"]);
  });
  it("fills a shortfall from the other kind, best first", () => {
    const onlyArticles = [opp("new_content", 1), opp("new_content", 2), opp("new_content", 3)];
    expect(splitPicks(onlyArticles, 5).map((o) => o.n)).toEqual([1, 2, 3]);
    const onlyAlts = [opp("comparison", 1)];
    expect(splitPicks(onlyAlts, 3).map((o) => o.n)).toEqual([1]);
  });
  it("picks one ticket when the run is one", () => {
    expect(splitPicks(ranked, 1).map((o) => o.type)).toEqual(["new_content"]);
  });
});

describe("the writer applies the comparison-page-writer rules to alternatives", () => {
  it("adds the rules for a comparison article", () => {
    const rules = comparisonRulesFor("comparison", false);
    expect(rules).toBe(COMPARISON_RULES);
    expect(rules).toContain("Verdict first");
    expect(rules).toContain("drawback");
    expect(rules).toContain("checked <date>");
  });
  it("leaves blog articles and page copy alone", () => {
    expect(comparisonRulesFor("new_content", false)).toBe("");
    expect(comparisonRulesFor("comparison", true)).toBe("");
  });
});
