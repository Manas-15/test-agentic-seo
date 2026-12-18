---
title: Improving existing pages
description: How the weekly audit finds pages that lost traffic or could rank better, and turns them into tickets.
order: 7
---

Writing new articles is only half the job. Each week, AgenticSEO also checks the pages you already have, finds the ones that are slipping or close to a breakthrough, and adds tickets to improve them. The audit itself is free.

> **Note:** The weekly audit needs Search Console. Without it the audit stops and tells you to connect it in **Settings**, on the **Search Console** tab. See [Search Console](/docs/connections/search-console).

## What the audit does

1. Compares the last 28 days of Google data with the 28 days before.
2. Flags pages with real movement: traffic that dropped, pages stuck on the second page of Google, pages with many views but few clicks, and new searches that bring people in.
3. Puts pages that lead to sign-ups or sales first, if you connected analytics.
4. The AI works out the likely cause and picks one action per page.
5. It adds tickets for the most important ones.

Pages with only small changes are left alone, because small numbers are normal noise. Pages that already have an open or recent ticket are skipped.

## What you get

| Action | Ticket type | Who handles it |
|---|---|---|
| Rewrite or update the page | **Refresh** | The AI writer, then the quality check |
| Better page title and description | **Title/meta** | The AI writer, then the quality check |
| Add links between pages | **Internal links** | The AI writer, then the quality check |
| A fix on your website, like a redirect or slow page | **Technical** | You. It lands in **Needs your decision** |
| Keep an eye on it | No ticket | Listed in the report only |

> **Warning:** On a page that already gets many clicks, the writer keeps the current title. Changing a title that ranks can lose traffic.

## Finish a technical ticket

1. Open the ticket and read the issue and why it matters.
2. Fix it on your website.
3. In **Done the fix?**, check the **Page URL** and click **Mark done**.

## Where to see the results

- New tickets appear under **Content**, on the **To do and in progress** tab.
- Reports appear on **Prompts > In AI answers**, in the **Agent reports** section.
- For daily ups and downs, open **Visibility > Google search results**.

> **Tip:** Search Console data runs 2 to 3 days behind, so the newest days always look low. Do not worry about the last few days.

## Site health check

A separate check, **Visibility > Site health**, looks at the basics on your live pages: titles, descriptions, headings, length, images, links and mobile tags. It scores each page out of 100.

1. Open **Visibility > Site health**.
2. Click **Check my pages**.

It reads up to 60 pages from your sitemap and costs no credits.

## Settings

Open **Settings**, then the **Schedule** tab.

| Setting | What it does |
|---|---|
| Audit day | Which weekday the audit runs (default Thursday) |
| Time (UTC) | What time it runs, to the minute (default 04:30) |
| Max tickets per audit | How many tickets to create each week (0 to 20, default 5) |

## Related

- [Search Console](/docs/connections/search-console)
- [Analytics](/docs/connections/analytics)
- [Finding article ideas](/docs/pipeline/keyword-research)
