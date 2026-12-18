---
title: Gaps and new articles
description: How questions where the AI does not name you become article ideas, and how to control how many you get.
order: 4
---

A gap is a question where the AI does not name your business. AgenticSEO turns gaps into article ideas called **tickets**. If a page exists but answers the question badly, you get a ticket to improve that page. If nothing answers it, you get a ticket for a new article. The AI writer then handles it like any other article.

## Which questions become tickets

A question becomes a ticket when:

1. Its **Your content** label is **update** or **new**.
2. It has no ticket yet.
3. The AI did not name you in at least 50% of the runs.

The most popular gaps come first. Each week the check creates up to **Max new tickets per run** tickets.

| Your content | Ticket you get |
|---|---|
| update | A **Refresh** ticket for the page that needs work |
| new | A **New article** ticket |

If you already have an open ticket on the same topic, the question is linked to it instead of making a new one.

## Make a ticket yourself

You do not have to wait for the weekly check.

1. Go to **Prompts > In AI answers**.
2. Use the **Next step** box and click **Write an article for this**, or find a question in the table.
3. Click **Create ticket** (for **new**) or **Update ticket** (for **update**).

Once a ticket exists, the row shows a link such as **Ticket #42**. Click it to open the article.

> **Note:** There is no button on **covered** questions, because a page already answers them well.

## What happens next

The ticket appears under **Content**, on the **To do and in progress** tab. The AI writes an outline, then the article, then checks its quality. You review the finished draft and publish it. See [How articles get written](/docs/pipeline/writer).

> **Warning:** The first draft of an article costs 10 credits, charged when the writer starts. If no draft is saved, the credits come back. Revising a draft later is free.

## Control how many you get

| Setting | Where | What it does |
|---|---|---|
| Max new tickets per run | **Settings > AI prompts** | Most gap tickets per week. Set 0 to only see the gaps |
| Articles the writer picks up per week | **Settings > Schedule** | How many articles the writer starts each week |
| Writer picks up the next to-do ticket by itself | **Settings > Schedule** | Turn off if you want to click **Write the article** yourself |

> **Tip:** Gap tickets share the writer's time with tickets from keyword research. If AI answers matter most to you, raise **Max new tickets per run** and lower **New tickets per research run**.

## After the article is live

1. Wait for the AI to find the page. This can take days or weeks.
2. On **Prompts > In AI answers**, click **Check now** on the question.
3. Compare the new rate with the old one.

If the rate does not move, hover the badge and read the latest answer. See what the cited pages have that yours lacks. Then [teach the app](/docs/pipeline/lessons) or improve the article again.

## If you do not want a ticket

- Open the ticket and click **Cancel this article**.
- Or click **Remove** on the question to stop tracking it.

> **Note:** Cancelling a ticket does not remove the question. It is still checked every week, which uses credits. Click **Remove** if you do not want to track it at all.
