// QA checks for the issues found in a manual review. Run: npm run test:checks-review
import assert from "node:assert/strict";
import { runChecks, normNumber } from "../src/lib/qa/checks";

const facts = "Explore plan is free: CSV and Excel uploads up to 100 MB, one canvas.\nTeam plan is $40 per user per month.\nStart free 14-day trial. No card for the trial.";

const bad = `## TL;DR
Upload your file, ask in plain English, check the chart.

You can chat with a CSV file in DashboardGPT. DashboardGPT makes the chart. The free Explore plan accepts uploads up to 50 MB. Start your free 15-day trial today.

## Is my data safe?
Your data is never used to train models and we never share it with third parties.

## Step 1: Upload
Open [the playground](https://www.dashboardgpt.org/playground) and see [pricing](https://dashboardgpt.org/pricing). Say your store had revenue of $412,000 in July.
`;

const r = runChecks(
  {
    title: "Chat With a CSV or Excel File and Get Charts, Not Paragraphs, in Minutes With AI",
    metaTitle: "Chat with CSV files",
    metaDescription: "Upload a spreadsheet and ask questions in plain English to get charts you can share.",
    bodyMarkdown: bad,
    keyword: "how to chat with a csv file",
    isRefresh: false,
    isHowTo: true,
  },
  {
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
  },
);
const by = Object.fromEntries(r.checks.map((c) => [c.id, c]));
for (const id of ["title_seo", "canonical_host", "claims_sourced", "product_numbers", "product_image"]) {
  console.log(`${by[id].passed ? "PASS" : "FAIL"} ${id}: ${by[id].detail}`);
}
assert.equal(by.title_seo.passed, false, "how-to title must start with 'How to'");
assert.match(by.title_seo.detail, /How to chat with a csv file: A Step-by-Step Guide/);
assert.equal(by.canonical_host.passed, false, "www mix must fail");
assert.equal(by.claims_sourced.passed, false, "privacy claim without a link must fail");
assert.equal(by.product_numbers.passed, false);
assert.match(by.product_numbers.detail, /50 MB/);
assert.match(by.product_numbers.detail, /15-day/);
assert.doesNotMatch(by.product_numbers.detail, /412,000/, "sample data is not a product number");
assert.equal(by.product_image.passed, false);
assert.equal(normNumber("14-day"), normNumber("14 days"));

const good = `## TL;DR
Upload your file, ask in plain English, check the chart.

The free Explore plan accepts uploads up to 100 MB. Start a free 14-day trial.

## Is my data safe?
Your data is never used to train models. Read [how we handle your data](https://dashboardgpt.org/learn/is-my-data-used-to-train-models).

![DashboardGPT canvas with a revenue chart](asset:11111111-1111-1111-1111-111111111111)

Open [the playground](https://dashboardgpt.org/playground). DashboardGPT shows the chart, and DashboardGPT keeps it on the canvas.
`;
const r2 = runChecks(
  {
    title: "How to Chat With a CSV or Excel File: A Step-by-Step Guide",
    metaTitle: "How to Chat With a CSV File (Step by Step)",
    metaDescription: "Learn how to chat with a CSV file: upload it, ask in plain English and check the chart in a few minutes.",
    bodyMarkdown: good,
    keyword: "how to chat with a csv file",
    isRefresh: false,
    isHowTo: true,
  },
  {
    maxReadingGrade: 12,
    banEmDash: true,
    bannedPhrases: [],
    minWords: 10,
    minImages: 0,
    imagesCritical: false,
    ctaUrls: [],
    siteUrl: "https://dashboardgpt.org",
    approvedFacts: facts,
    libraryAssetIds: ["11111111-1111-1111-1111-111111111111"],
    productName: "DashboardGPT",
  },
);
const by2 = Object.fromEntries(r2.checks.map((c) => [c.id, c]));
for (const id of ["title_seo", "meta_keyword", "canonical_host", "claims_sourced", "product_numbers", "product_image"]) {
  assert.equal(by2[id].passed, true, `${id} should pass: ${by2[id].detail}`);
}
console.log("CHECKS-REVIEW PASS: the reviewed draft fails 5 new checks; a fixed draft passes them");
