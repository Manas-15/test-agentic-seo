---
title: Settings
description: What each Settings tab does, and how the AI can fill in your business profile for you.
order: 14
---

**Settings** is where you tell the app about your business, connect your tools, and set the rules for every article. In the left sidebar, click **Settings**. Each tab is its own page, so save each one after you change it.

## The tabs at a glance

| Tab | What it is for |
|---|---|
| **General** | Site name, website address, website platform, target country and language, and deleting the site |
| **Business** | What the app writes from: your business, facts, voice and competitors |
| **CTAs** | The buttons and links your articles send readers to |
| **Publishing** | Whether you publish by hand or send articles to WordPress |
| **Search Console** | Connect Google Search Console, and choose keyword sources |
| **AI prompts** | Which assistants are checked and how often |
| **Analytics** | Connect Google Analytics 4 or PostHog to see which pages convert |
| **Data services** | Optional paid data and screenshot services |
| **Schedule** | The weekly days and times, and how many articles the writer takes |
| **Emails** | Which emails you get |
| **QA rules** | The rules every draft is checked against |

## Business

The more the app knows about your business, the better the articles. Fill in:

- **What the business does**, **Ideal customers** and **Products and services**.
- **Approved product facts**: pricing, features and limits, one per line. The quality check fails any product claim that is not here.
- **Prohibited claims** and **Banned words and phrases**: what the writer must never say.
- **Brand voice**, **Competitors**, **Seed topics for keyword research** and **Topics to avoid**.

### Let the AI fill it in

1. Click **Generate from my website with AI**. The AI reads your public pages.
2. Under each field, read the suggestion.
3. Click **Use this** to replace the field, **Add to mine** to add it after your text, or **Dismiss** to ignore it.
4. Click **Save**.

Nothing is saved until you click **Save**. Check the product facts closely: you know which ones are current.

> **Tip:** Click **Check facts against my website** now and then. Outdated facts lead to wrong articles.

## CTAs

A call to action is the link that asks the reader to act, such as **Start free trial**. Every article must have at least one, and the quality check fails an article without one. Click **Suggest CTAs from my website** to find signup, trial, demo and pricing links, then check them and click **Save**.

## Publishing

Choose how finished articles leave the app:

- **I publish by hand**: you copy or download each article and put it on your website.
- **WordPress**: the app sends articles to your WordPress site. Enter the WordPress address and username, and an application password. Click **Test connection**, then **Save**.

The **Publishing** tab under **Content** lists every article the app sent. See [Your article plan](/docs/app/ticket-board).

## Search Console and analytics

- **Search Console**: connect it with a service account key, a robot login that can read your Search Console data. The steps are on the tab, and in [Search Console](/docs/connections/search-console). The same tab holds the free keyword sources.
- **Analytics**: connect Google Analytics 4 or PostHog so the app knows which pages lead to conversions. See [Analytics](/docs/connections/analytics).

## AI prompts

Choose whether the weekly prompt check runs, how many prompts to track, how many runs each prompt gets, and whether to check ChatGPT, Gemini or both. More runs give a steadier percentage but use more credits. See [AI answers](/docs/app/insights).

## Schedule

Set the weekday and hour (UTC) for keyword research and audits, how many tickets each one may create, and how many articles the writer takes per week. Tick **Writer picks up the next to-do ticket by itself** if you want the writer to start without you. It takes at most one a day.

## QA rules

These rules decide whether a draft passes the quality check: the maximum reading grade, the minimum score out of 40, the number of rewrites before a person looks, minimum words, minimum images, and whether em dashes fail a draft. A draft that fails a rule goes back to the writer with the failing check named. See [QA gate](/docs/pipeline/qa-gate).

## Delete a site

On the **General** tab, **Delete site** removes the site and all its articles and history.

> **Warning:** Deleting a site cannot be undone.

## Emails

The **Emails** tab chooses which emails you get. See [Emails](/docs/app/emails).
