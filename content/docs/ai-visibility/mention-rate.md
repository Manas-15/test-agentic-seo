---
title: Mention rate
description: What the mention rate means, why each question is asked several times, and how to read the colors.
order: 2
---

The mention rate is the share of AI answers that name your business or link to your site. AI answers change almost every time, so AgenticSEO asks each question several times and shows a percentage, not a single yes or no. A question counts as "visible" when the rate is 50% or more.

## Why one answer is not enough

Ask ChatGPT the same question twice and you often get two different lists of brands. SparkToro and Gumshoe found that the same prompt gave the same brand list in fewer than 1 in 100 runs. One check is luck. A rate over several runs shows a real pattern.

Read more on our blog: [Why AI answers change](/blog/why-ai-answers-change-mention-rate).

## How it is counted

For each answer, AgenticSEO records:

- **Named:** the answer mentions your site name or web address.
- **Cited:** the answer links to a page on your site.
- **Competitors:** which of your competitors the answer names.

A cited answer also counts as named. The mention rate is the number of named answers divided by the number of answers received. Answers that failed (for example, the AI was busy) are left out. If every run fails, the cell shows **error**. Hover over it to read why.

> **Tip:** The check looks for your **Site name**. Set it in **Settings > General** the way people write your brand, for example "Acme Payroll", not "Acme Payroll Website".

## Read the numbers

Go to **Prompts > In AI answers**. Each AI has a box with a big percentage: how often that AI named you across all your questions.

Each question row shows a colored badge per AI:

| Color | Meaning |
|---|---|
| Green | Visible (50% or more) and linked to your site at least once |
| Blue | Visible, but never linked |
| Amber | Named sometimes, but below 50% |
| Gray | Never named |

Beside the badge you see something like `3/5 · 1 cited`: named in 3 of 5 answers, linked in 1. Hover the badge to see the date, the competitors named and an excerpt of the latest answer.

## How many runs

Set **Runs per prompt** in **Settings > AI prompts** (1 to 10). More runs give a steadier number. Each question costs 1 credit per check however many runs you choose, but your plan caps the runs.

> **Warning:** A small number of runs swings a lot. With 3 runs, one extra mention moves the rate by 33 points. Do not draw big conclusions from 1 or 2 runs.

## How to raise your rate

Nobody can promise citations, including us. These steps make them more likely:

1. **Answer the question early on the page.** Our writer does this for articles made from gaps.
2. **Add facts and sources.** The GEO-bench paper (KDD 2024) found that adding statistics, quotes and sources raised visibility up to 40% in tests. Keyword stuffing lowered it.
3. **Keep pages fresh.** Ahrefs found ChatGPT cites newer pages than Google results do.
4. **Rank in normal search too.** Seer Interactive found 87% of SearchGPT citations matched Bing top results.
5. **Look at who gets cited instead.** See [Competitors](/docs/ai-visibility/competitors).

## Check again after a change

After you publish or update a page, click **Check now** on that question. Give the AI time to find the new page, often days or weeks, before you expect a change.
