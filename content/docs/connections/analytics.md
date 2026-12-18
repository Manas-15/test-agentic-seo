---
title: Connect analytics
description: Connect Google Analytics 4 or PostHog so the AI focuses on pages that bring sign-ups, sales or leads.
order: 2
---

Analytics tells you which pages lead visitors to sign up, buy or get in touch. When you connect it, AgenticSEO puts those pages and similar topics first. This step is optional. Without it, the AI uses search data only. You can use Google Analytics 4 (free) or PostHog.

## First, set your calls to action

A call to action (CTA) is the button or link you want readers to click, such as "Start free trial". Every article must link to at least one, and the quality check fails any that do not.

1. Open **Settings**, then the **CTAs** tab.
2. Under **Calls to action**, type a label and a link. Click **Add CTA** for more.
3. Under **Other conversion pages**, list pages such as pricing or demo, one link per line.
4. Click **Save**.

> **Tip:** Click **Suggest CTAs from my website** and the AI proposes some. Check them, then click **Save**.

## Choose a provider

Open **Settings**, then the **Analytics** tab.

| Provider | What you need |
|---|---|
| Google Analytics 4 | A property ID. Uses the same Google login as Search Console |
| PostHog | Host, project ID, conversion event and a personal API key |
| None | Nothing. The AI uses search data only |

## Connect Google Analytics 4

Set up [Search Console](/docs/connections/search-console) first, because Analytics uses the same service account.

1. In Google Analytics, open **Admin > Property access management**.
2. Add the service account email as a **Viewer**. The Analytics tab shows the email to add.
3. In Google Cloud, in the same project, enable the **Google Analytics Data API**.
4. In Google Analytics, open **Admin > Property details** and copy the **property ID**. It is only digits, for example `412345678`.
5. In AgenticSEO, choose **Google Analytics 4** and enter the **GA4 property ID**.
6. Optional: enter a **Key event name**, such as `sign_up`. Leave it empty to count all key events.
7. Click **Save**, then **Test Google Analytics 4**.

> **Note:** The property ID is not the measurement ID. Measurement IDs start with `G-`.

## Connect PostHog

1. In PostHog, create a personal API key with **query:read** access to your project.
2. In AgenticSEO, choose **PostHog** and fill in the boxes:

| Box | What to enter |
|---|---|
| PostHog host | Your PostHog address. The default is `https://us.posthog.com`. EU accounts need their EU address |
| PostHog project ID | The project to read |
| Conversion event name | The event that means success, such as `signup_completed` |
| PostHog personal API key | Starts with `phx_` |

3. Click **Save**, then **Test PostHog**.

## See the pages that convert

1. Open **Prompts**, then the **In AI answers** tab.
2. Find the card **Pages that bring conversions (analytics, 30 days)**. It shows visits, converting sessions and the rate for each page.
3. Click **Sync conversions** to refresh it now.

## See visits from AI assistants in Google Analytics

AgenticSEO measures AI visibility with its own checks. To also see visits that come from AI assistants, add a filter in Google Analytics. This is a Google setting, not an AgenticSEO setting.

1. In Google Analytics, open **Reports > Acquisition > Traffic acquisition**.
2. Change the primary dimension to **Session source**.
3. Add a filter on **Session source** that matches this pattern:

```
^(chatgpt\.com|chat\.openai\.com|gemini\.google\.com|bard\.google\.com|copilot\.microsoft\.com|perplexity\.ai|www\.perplexity\.ai|claude\.ai)$
```

4. Save it so you can reuse it.

Some AI apps send no source, so this undercounts. See our blog post [Track AI referral traffic in GA4](/blog/track-ai-referral-traffic-ga4).

## If something looks wrong

| Message | Fix |
|---|---|
| Google Analytics denied access | Add the service account as a Viewer and turn on the Google Analytics Data API |
| The GA4 property ID is a number | You entered a measurement ID or a link. Use the number from Property details |
| Upload the Google service account key in the Search Console section first | Connect Search Console first |
| PostHog error 401 or 403 | Check the API key and its **query:read** access |

See [Troubleshooting](/docs/account/troubleshooting) for more.
