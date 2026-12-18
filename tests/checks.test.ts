import { runChecks, readingGrade, containsKeyword } from "@/lib/qa/checks";

const md = `## TL;DR
Run payroll in three steps. Add staff, set pay, and click run. It takes ten minutes.

You can run payroll for a small business with simple software. Payroll software for small business saves time. You add your team once. Then each month you check the numbers and pay.

## Step 1: Add your staff
Open the app. Click "Add employee". Type the name, bank details and salary.

![The Acme add employee screen with name and salary fields](asset:1234)

## Step 2: Set the pay rules
Pick the pay date. Pick the tax rules for your state. Save.

## Step 3: Run it
Click run. Check the totals. Approve. Read the [pricing page](https://acme.com/pricing) or [start a free trial](https://acme.com/signup).

## FAQ
### Is it hard?
No. Most owners finish in one sitting — it is easy.
`;

describe("runChecks on a plain-language article", () => {
  const r = runChecks(
    { title: "Payroll Software for Small Business: A Simple Guide", metaTitle: "Payroll software for small business", metaDescription: "x".repeat(130), bodyMarkdown: md, keyword: "payroll software for small business", isRefresh: false },
    { maxReadingGrade: 7, banEmDash: true, bannedPhrases: ["delve", "seamless"], minWords: 50, minImages: 1, imagesCritical: true, ctaUrls: ["https://acme.com/signup"], siteUrl: "https://acme.com" },
  );
  const by = Object.fromEntries(r.checks.map((c) => [c.id, c]));
  it("passes reading grade, sentence and paragraph length", () => {
    expect(by.reading_grade.passed).toBe(true);
    expect(by.long_sentences.passed).toBe(true);
    expect(by.long_paragraphs.passed).toBe(true);
  });
  it("passes the banned-phrase and keyword-title checks", () => {
    expect(by.banned_phrases.passed).toBe(true);
    expect(by.keyword_title.passed).toBe(true);
  });
  it("flags the em dash in the FAQ answer", () => {
    expect(by.em_dash.passed).toBe(false);
  });
});

describe("text helpers", () => {
  it("reads very hard text as a high grade", () => {
    const hard = "The comprehensive implementation of organizational remuneration infrastructure necessitates considerable administrative coordination across multiple jurisdictional regulatory frameworks, particularly regarding statutory withholding obligations and contributions. ".repeat(3);
    expect(readingGrade(hard)).toBeGreaterThan(12);
  });
  it("matches a singular keyword against a plural phrase", () => {
    expect(containsKeyword("Best payroll apps", "payroll app")).toBe(true);
  });
});

describe("long paragraph detail", () => {
  it("quotes the paragraph start and end and says where to split", async () => {
    const { longParagraphDetail } = await import("@/lib/qa/checks");
    const sentence = (n: number) => `Sentence number ${n} has exactly ten plain words in it for sure.`;
    const para = Array.from({ length: 9 }, (_, i) => sentence(i + 1)).join(" ");
    const out = longParagraphDetail([para]);
    expect(out).toContain("1 paragraph has more than 80 words");
    expect(out).toContain("Sentence number 1 has");
    expect(out).toContain("for sure.");
    expect(out).toMatch(/Start a new paragraph at: "Sentence number \d/);
  });
});

describe("cover images", () => {
  const body = md.replace(/!\[[^\]]*\]\(asset:1234\)/, "") + "\nAcme helps. Acme is simple.\n";
  const base = { title: "Payroll Software for Small Business: A Simple Guide", metaTitle: "Payroll software for small business", metaDescription: "x".repeat(130), bodyMarkdown: body, keyword: "payroll software for small business", isRefresh: false };
  const rules = { maxReadingGrade: 7, banEmDash: true, bannedPhrases: [], minWords: 50, minImages: 1, imagesCritical: true, ctaUrls: [], siteUrl: "https://acme.com", libraryAssetIds: ["cover-1", "shot-1"], productName: "Acme" };
  const by = (input: object) => Object.fromEntries(runChecks({ ...base, ...input }, rules).checks.map((c) => [c.id, c]));

  it("counts no image when the article has only text", () => {
    expect(by({}).images.passed).toBe(false);
  });
  it("counts the cover as an image, but an automatic cover is not a product screenshot", () => {
    const r = by({ coverImages: [{ alt: "Blog cover: Payroll", assetId: "cover-1" }] });
    expect(r.images.passed).toBe(true);
    expect(r.product_image?.passed).toBe(false);
  });
  it("accepts a cover chosen from the library as the product screenshot", () => {
    const r = by({ coverImages: [{ alt: "Acme dashboard screenshot", assetId: "shot-1", chosen: true }] });
    expect(r.images.passed).toBe(true);
    expect(r.product_image.passed).toBe(true);
  });
});
