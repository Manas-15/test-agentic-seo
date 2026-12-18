import { runChecks, normNumber } from "@/lib/qa/checks";

const facts = "Explore plan is free: CSV and Excel uploads up to 100 MB, one canvas.\nTeam plan is $40 per user per month.\nStart free 14-day trial. No card for the trial.";

const bad = `## TL;DR
Upload your file, ask in plain English, check the chart.

You can chat with a CSV file in DashboardGPT. DashboardGPT makes the chart. The free Explore plan accepts uploads up to 50 MB. Start your free 15-day trial today.

## Is my data safe?
Your data is never used to train models and we never share it with third parties.

## Step 1: Upload
Open [the playground](https://www.dashboardgpt.org/playground) and see [pricing](https://dashboardgpt.org/pricing). Say your store had revenue of $412,000 in July.
`;

const good = `## TL;DR
Upload your file, ask in plain English, check the chart.

The free Explore plan accepts uploads up to 100 MB. Start a free 14-day trial.

## Is my data safe?
Your data is never used to train models. Read [how we handle your data](https://dashboardgpt.org/learn/is-my-data-used-to-train-models).

![DashboardGPT canvas with a revenue chart](asset:11111111-1111-1111-1111-111111111111)

Open [the playground](https://dashboardgpt.org/playground). DashboardGPT shows the chart, and DashboardGPT keeps it on the canvas.
`;

const rules = {
  maxReadingGrade: 12,
  banEmDash: true,
  bannedPhrases: [],
  minWords: 10,
  minImages: 0,
  imagesCritical: false,
  ctaUrls: [],
  siteUrl: "https://dashboardgpt.org",
  approvedFacts: facts,
  docUrls: [],
  libraryAssetIds: ["11111111-1111-1111-1111-111111111111"],
  productName: "DashboardGPT",
};

describe("review checks on a flawed draft", () => {
  const r = runChecks(
    { title: "Chat With a CSV or Excel File and Get Charts, Not Paragraphs, in Minutes With AI", metaTitle: "Chat with CSV files", metaDescription: "Upload a spreadsheet and ask questions in plain English to get charts you can share.", bodyMarkdown: bad, keyword: "how to chat with a csv file", isRefresh: false, isHowTo: true },
    rules,
  );
  const by = Object.fromEntries(r.checks.map((c) => [c.id, c]));
  it("fails a how-to title that does not start with 'How to'", () => {
    expect(by.title_seo.passed).toBe(false);
    expect(by.title_seo.detail).toMatch(/How to chat with a csv file: A Step-by-Step Guide/);
  });
  it("fails a www host", () => {
    expect(by.canonical_host.passed).toBe(false);
  });
  it("fails a privacy claim with no link", () => {
    expect(by.claims_sourced.passed).toBe(false);
  });
  it("fails numbers that are not in the approved facts, and ignores sample data", () => {
    expect(by.product_numbers.passed).toBe(false);
    expect(by.product_numbers.detail).toMatch(/50 MB/);
    expect(by.product_numbers.detail).toMatch(/15-day/);
    expect(by.product_numbers.detail).not.toMatch(/412,000/);
  });
  it("fails a product article with no library image", () => {
    const noImage = runChecks(
      { title: "t", metaTitle: "t", metaDescription: "d", bodyMarkdown: "## A\nDashboardGPT is good. DashboardGPT helps.",keyword: "k", isRefresh: false },
      rules,
    );
    expect(noImage.checks.find((c) => c.id === "product_image")!.passed).toBe(false);
  });
});

describe("review checks on a fixed draft", () => {
  const r2 = runChecks(
    { title: "How to Chat With a CSV or Excel File: A Step-by-Step Guide", metaTitle: "How to Chat With a CSV File (Step by Step)", metaDescription: "Learn how to chat with a CSV file: upload it, ask in plain English and check the chart in a few minutes.", bodyMarkdown: good, keyword: "how to chat with a csv file", isRefresh: false, isHowTo: true },
    rules,
  );
  const by2 = Object.fromEntries(r2.checks.map((c) => [c.id, c]));
  it.each(["title_seo", "meta_keyword", "canonical_host", "claims_sourced", "product_numbers", "product_image"])("passes %s", (id) => {
    expect(by2[id].passed).toBe(true);
  });
});

describe("normNumber", () => {
  it("treats '14-day' and '14 days' as the same number", () => {
    expect(normNumber("14-day")).toBe(normNumber("14 days"));
  });
});
