---
title: Keyword sources
description: Choose where AgenticSEO looks for article ideas: Search Console, Google Autocomplete, Bing Webmaster Tools and DataForSEO.
order: 3
---

A keyword is a phrase people type into a search box. AgenticSEO finds ideas from your Search Console data and, if you choose, from extra sources. More sources give the AI more ideas and better demand estimates. You can start with the free ones.

## Compare the sources

| Source | Cost | What it gives |
|---|---|---|
| Google Search Console | Free | Searches that already show your site, with clicks and position |
| Google Autocomplete | Free, no key | Long phrases people really type |
| Bing Webmaster Tools | Free key | Related phrases with Bing counts |
| DataForSEO | Paid, optional | Google monthly searches and difficulty |

> **Tip:** Start with Search Console and Google Autocomplete. Add DataForSEO later if you want Google search numbers.

## Choose your sources

1. Open **Settings**, then the **Search Console** tab.
2. Find the card **Keyword sources**.
3. Tick the sources you want.
4. Click **Save**.
5. Use **Test Google Autocomplete** or **Test Bing** to check them.

Google Autocomplete is on by default and needs no setup.

## Add seed topics

Seeds are the starting phrases for the search. Add them so the ideas stay on topic.

1. Open **Settings**, then the **Business** tab.
2. In **Seed topics for keyword research**, type phrases separated by commas or new lines. For example: `payroll software, salary slip format`.
3. Click **Save**.

If you leave it empty, the AI uses your **Products and services**.

Ideas are looked up for the **Target location** and **Language code** in **Settings > General**. Click **Detect location and language from my website** to fill them in.

## Set up Bing Webmaster Tools

1. Sign in to Bing Webmaster Tools and verify your site. You can import it from Google Search Console.
2. In Bing, open **Settings > API access** and copy your API key.
3. In AgenticSEO, open **Settings > Search Console** and tick **Bing Webmaster Tools (free, beta)**.
4. Paste the key into **Bing Webmaster API key**.
5. Click **Save**, then **Test Bing**.

> **Note:** Bing numbers are usually lower than Google numbers. The AI treats them as a hint about demand, not a Google figure.

## Set up DataForSEO

1. Create a DataForSEO account and add credit.
2. In AgenticSEO, open **Settings**, then the **Data services** tab.
3. In the card **DataForSEO (paid, optional)**, enter your **API login** and **API password**.
4. Click **Save**, then **Test connection**.
5. On the **Search Console** tab, make sure **DataForSEO (paid)** is ticked in **Keyword sources**.

To remove it, clear the login and save.

> **Warning:** DataForSEO charges you for each request. Check their site for current prices and set a budget in your DataForSEO account.

## What the AI does with the ideas

It collects ideas from each source, scores them, and drops the ones that do not fit. If no source returns data, it uses Search Console and your business details, and says what was missing in its report. See [Keyword research](/docs/pipeline/keyword-research).

## Check which sources ran

- The **Set up** card on **Home** lists your active keyword sources.
- The log in **Activity > What the app did** shows which sources were used.
