import { isPageUrl, needsCoverImage } from "@/lib/agents/content-context";

describe("only /blog/ addresses are articles; every other page address is a page", () => {
  it("treats non-blog addresses as pages", () => {
    expect(isPageUrl("https://www.1ai.tools/templates/submission-checklist")).toBe(true);
    expect(isPageUrl("https://www.1ai.tools/pricing")).toBe(true);
    expect(isPageUrl("https://www.1ai.tools/blog")).toBe(false);
    expect(isPageUrl("https://www.1ai.tools/blog/best-tools")).toBe(false);
    expect(isPageUrl("https://www.1ai.tools/blogging-tips")).toBe(true);
    expect(isPageUrl(null)).toBe(false);
  });
  it("gives pages no article cover, and blog articles one", () => {
    expect(needsCoverImage("new_content", "https://www.1ai.tools/templates/submission-checklist")).toBe(false);
    expect(needsCoverImage("new_content", "https://www.1ai.tools/blog/best-tools")).toBe(true);
  });
});
import { runChecks, type CheckInput, type CheckRules } from "@/lib/qa/checks";

const rules = (minImages: number): CheckRules => ({
  maxReadingGrade: 12, banEmDash: true, bannedPhrases: [], minWords: 5, minImages, imagesCritical: true, ctaUrls: [], siteUrl: "https://acme.test",
});
const input: CheckInput = {
  title: "Use cases", metaTitle: "Use cases", metaDescription: "A hub of use cases for every team.", bodyMarkdown: "Pick the use case closest to your work.\n", keyword: "use cases", isRefresh: true,
};
const images = (r: CheckRules) => runChecks(input, r).checks.find((c) => c.id === "images")!;

describe("cover images are optional for pages that only get link or snippet edits", () => {
  it("needs a cover for articles and refreshes, not for link or snippet edits", () => {
    expect(["new_content", "refresh", "landing_page", "comparison"].every((t) => needsCoverImage(t))).toBe(true);
    expect(needsCoverImage("internal_links")).toBe(false);
    expect(needsCoverImage("snippet")).toBe(false);
  });
  it("the Images check fails with no image when one is required, and passes when the minimum is 0", () => {
    expect(images(rules(1)).passed).toBe(false);
    expect(images(rules(0)).passed).toBe(true);
  });
});

describe("refresh of a product page", () => {
  it("needs no cover for pricing, home and other site pages, but does for a blog post", () => {
    expect(needsCoverImage("refresh", "http://localhost:3000/pricing")).toBe(false);
    expect(needsCoverImage("refresh", "https://www.example.com/")).toBe(false);
    expect(needsCoverImage("refresh", "https://www.example.com/security")).toBe(false);
    expect(needsCoverImage("refresh", "https://www.example.com/blog/best-tools")).toBe(true);
    expect(needsCoverImage("new_content", "https://www.example.com/pricing")).toBe(false);
  });
});
