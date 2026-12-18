---
title: How articles get written
description: What the AI writer does with each ticket, what a finished draft contains, and what you do next.
order: 2
---

The AI writer turns each ticket into a full article. It follows the outline, your business facts and your rules. It never publishes anything: every draft goes through a [quality check](/docs/pipeline/qa-gate) first, and you decide what goes live.

## When the writer starts

| Trigger | What happens |
|---|---|
| Automatic | If **Writer picks up the next to-do ticket by itself** is on, the writer starts the next ticket, up to **Articles the writer picks up per week** |
| You click **Write the article** | The writer starts that ticket now |
| You click **Rewrite the article** | The writer makes a new version |
| You click **Improve this article again** | On a published article, the writer makes a new version with fresh data |

If a ticket has no outline yet, the AI writes one first. It usually takes a few minutes. The ticket page updates by itself, and **Stop** halts the writer after its current step.

> **Warning:** The first draft of an article costs 10 credits. If the writer stops before saving a draft, the credits come back. Rewrites, revising with notes and quality checks are free.

## Rewrites use the latest search numbers

When a page is already live, the writer reads its search numbers from Google Search Console before it rewrites. It reads the last 28 days, ending three days ago, which is the newest data Google has finished. It then fixes what those numbers show: a weak title when people see the page but do not click, or a weak article when the page ranks below the first page. This applies to a ticket you opened from **Google search results**, to **Improve this article again**, and to **Rewrite the article**.

If Search Console cannot be reached, the writer uses the numbers it saved from the last daily pull, and the activity log says so.

## What every article contains

- A **TL;DR** at the top.
- A short answer to the main question right away.
- Sections that each open with a direct answer.
- Images, such as screenshots.
- An **FAQ** at the end.
- A call to action that links to your conversion page.
- A page title and a Google description.

The writing uses simple words and short paragraphs. It avoids long dashes, filler phrases and any **Banned words and phrases** you set. Prices, limits and plan details come only from **Approved product facts**.

> **Warning:** The writer cannot know facts you did not give it. If your approved facts are thin, articles stay vague, and the quality check fails drafts that add numbers you did not approve. Fill in **Settings > Business** carefully.

## Images

The writer uses two kinds of images:

- **Your own screenshots**, from the **Images** tab under **Content**. It picks them by their description.
- **Automatic screenshots** of public web pages it names.

> **Tip:** Upload screenshots of your product and describe each one clearly. The description becomes the image's alt text. See [Screenshots](/docs/connections/screenshots).

## Read your draft

1. Open **Content** and click the ticket.
2. In the **Draft** tab, read the article. Use **Preview** to see how it will look.
3. If something is off, click **Edit draft**. Your changes save as a new version.
4. Or select text and add a note, then click **Rewrite the article**.

Each version is kept. Use the version list to switch between `v1`, `v2` and so on, with a note on whether each passed the quality check.

## Get the article out

When the draft passes, you can send it to WordPress or copy it by hand. See [Publishing](/docs/pipeline/publishing).

## Teach the writer

If the writer keeps making the same mistake, open the ticket, click **More options**, then **Teach the app**. Choose **The writer** and write the rule. Every later draft follows it. See [Teach the app](/docs/pipeline/lessons).
