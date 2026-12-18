---
title: Search results for plans
description: Choose a service that lets the AI read the live Google top 10 results before it plans an article.
order: 4
---

Before an article is written, the AI makes a plan. It works best when it can see what already ranks for the topic: the top 10 results and the "People also ask" questions. A search results service provides that. This is optional. Without one, the plan uses the AI's own knowledge.

## Compare the services

| Service | Results from | Free use | Needs |
|---|---|---|---|
| Automatic | The first service below that has a key | Depends on the service | Nothing |
| SerpApi | Google | About 250 searches a month | SerpApi API key |
| Serper.dev | Google | 2,500 free searches once, then paid | Serper API key |
| Brave Search | Brave's own index, not Google | About $5 free credit a month | Brave Search API key |
| DataForSEO | Google | Paid | Your DataForSEO login |
| None | No live results | Free | Nothing |

Free amounts can change. Check each company's site for current prices.

> **Tip:** For a small site, one SerpApi or Serper key is usually enough. Each plan needs one search, and ideas make about 5 plans a week by default.

## Set it up

1. Open **Settings**, then the **Data services** tab.
2. Find the card **Search results for briefs (SERP)**.
3. Choose a service.
4. Paste its key. For DataForSEO, fill in the **DataForSEO** card below instead.
5. Click **Save**.
6. Click **Test search results**.

A good test names the service that worked, lists the top websites for a sample phrase, and counts the "People also ask" questions.

## How Automatic works

With **Automatic**, the app uses the first service that has a key, in this order: SerpApi, Serper.dev, Brave Search, DataForSEO. If none has a key, the plan comes from the AI's own knowledge. The **Set up** card on **Home** shows which service is in use.

## What the AI does with the results

The plan includes a summary of what ranks:

- The kinds of pages that rank, such as guides, lists or product pages.
- Sections that most top results share.
- Gaps your article can fill.
- Risks, such as results full of big brands.

The questions in "People also ask" help shape the outline. See [Writer](/docs/pipeline/writer).

## If something looks wrong

If a lookup fails, the plan is still written, just without live results. The log in **Activity > What the app did** says why.

| Problem | Fix |
|---|---|
| Free allowance used up | Wait for the monthly reset, add credit, or choose another service. Automatic does not switch by itself when one runs out |
| Key not valid | Copy the key again from the company's dashboard |
| "No key for this service yet" | Paste and save the key first |
| "Search results are off" | You chose **None** |

> **Note:** Brave uses its own index, so its results can differ from Google. That is fine for plans. SerpApi, Serper and DataForSEO show what Google shows.

## Cost

The search service bills you directly, not through your credits. See [Keyword sources](/docs/connections/keyword-sources) and [Keyword research](/docs/pipeline/keyword-research).
