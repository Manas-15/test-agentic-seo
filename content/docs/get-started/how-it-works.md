---
title: How it works
description: The weekly steps the AI follows for your site, when they run, and where you stay in control.
order: 3
---

Each week the AI looks for article ideas, checks how you appear in ChatGPT and Gemini, writes drafts, and checks them. Everything becomes an article card on the **Content** board, so you can see what was done and why. Nothing goes live until you publish it.

## The weekly steps

1. **Find ideas.** The AI uses your search data to find topics worth writing about, and writes a short plan for each. See [Keyword research](/docs/pipeline/keyword-research).
2. **Check AI answers.** It asks ChatGPT and Gemini your buyers' questions and turns the gaps into articles. See [Prompts](/docs/ai-visibility/prompts).
3. **Write.** The AI writes a draft from the plan. See [Writer](/docs/pipeline/writer).
4. **Check quality.** Automatic checks plus an AI editor review test the draft against your business facts. A draft that fails goes back to be rewritten. See [Quality check](/docs/pipeline/qa-gate).
5. **You publish.** You publish passed drafts on your own website. See [Publishing](/docs/pipeline/publishing).
6. **Review your pages.** A site check compares the last 28 days with the 28 days before and suggests improvements. See [Audits](/docs/pipeline/audits).
7. **Learn from conversions.** If you connect analytics, pages that bring sign-ups or leads come first. See [Analytics](/docs/connections/analytics).
8. **Learn from you.** Notes you add in **Teach the app** go into every later prompt. See [Lessons](/docs/pipeline/lessons).

## When things run

Open **Settings > Schedule** to change the timing.

| Setting | What it does | Default |
|---|---|---|
| Run the agents on a schedule | Turns scheduled work on or off | On |
| Keyword research day | The day ideas are found | Monday |
| Audit day | The day the site check runs | Thursday |
| Time (UTC) | The time both start, to the minute | 04:30 |
| New tickets per research run | Most new articles one run adds | 5 |
| Max tickets per audit | Most improvements one check adds | 5 |
| Articles the writer picks up per week | Weekly writing limit | 3 |
| Writer picks up the next to-do ticket by itself | Automatic writing, at most one a day | On |

The AI answers check runs weekly after the idea search, if **Run the AI prompts check every week** is on in **Settings > AI prompts**. Search Console numbers are pulled every day.

> **Tip:** You can start any job by hand. Use **Find new article ideas** on **Home**, or **Write now** on an article.

## Article statuses

Every piece of work is a **ticket**, which is the app's word for an article card. The board groups them in columns.

| Column | Meaning |
|---|---|
| To do | Waiting for the AI to write it |
| In progress | Being written, checked, rewritten or published |
| Ready | Passed the quality check, not live yet |
| Needs your decision | The check kept failing, or it needs work on your website |
| Published | Live (the last 30 days are shown) |
| Cancelled | Set aside. Hidden unless you choose to show it |

A draft moves to **Needs your decision** when it fails the quality check more times than **Max rewrites before a human looks** allows in **Settings > QA rules**. Technical findings from site checks start there, because the AI cannot change your website.

## Where you stay in control

- **Review links:** share a draft with someone who has no account. See [Review links](/docs/pipeline/review-links).
- **Teach the app:** tell the AI how your business works. It follows this every time.
- **Cancel:** open an article and click **Cancel this article** to stop it and set it aside. On **Activity**, click **Stop** to halt a running job. Work saved before that is kept.

> **Note:** Only drafts that pass the quality check can be published. The app refuses to publish one that failed.

## See what the AI did

- **Activity > What the app did** lists every run and its log.
- **Activity > Cost** shows the credits each day and each job used. See [Credits and usage](/docs/account/ai-usage).
