import { runChecks, readingGrade, syllables, containsKeyword } from "../src/lib/qa/checks";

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
const r = runChecks(
  { title: "Payroll Software for Small Business: A Simple Guide", metaTitle: "Payroll software for small business", metaDescription: "x".repeat(130), bodyMarkdown: md, keyword: "payroll software for small business", isRefresh: false },
  { maxReadingGrade: 7, banEmDash: true, bannedPhrases: ["delve", "seamless"], minWords: 50, minImages: 1, imagesCritical: true, ctaUrls: ["https://acme.com/signup"], siteUrl: "https://acme.com" },
);
for (const c of r.checks) console.log(c.passed ? "PASS" : c.critical ? "FAIL" : "WARN", c.id, "-", c.detail);
console.log("grade", r.readingGrade, "words", r.wordCount);
console.log("syllables", ["payroll", "business", "the", "software", "simple"].map((w) => `${w}:${syllables(w)}`).join(" "));
console.log("hard text grade", readingGrade("The comprehensive implementation of organizational remuneration infrastructure necessitates considerable administrative coordination across multiple jurisdictional regulatory frameworks, particularly regarding statutory withholding obligations and contributions. ".repeat(3)));
console.log("kw plural", containsKeyword("Best payroll apps", "payroll app"));
