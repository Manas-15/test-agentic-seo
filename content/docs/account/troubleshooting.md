---
title: Troubleshooting
description: Fix the most common problems: a Search Console error, an article that needs your decision, or a job that seems stuck.
order: 3
---

Most problems come from a connection, a permission or a setting. Start with the error message. It shows on the article card, in **Activity > What the app did**, or under a **Test** button. Find it below and follow the fix.

> **Tip:** After you change a connection, click **Save**, then its test button. A test sends a real request, so it finds most problems before a job does.

## Credits and plan messages

| What you see | What it means | What to do |
|---|---|---|
| Out of credits, or "Not enough for another article" | Your credits are used up | Upgrade or add a top-up on **Plan and usage** |
| Your free credits have expired | The 7 days passed | Choose a plan on **Plan and usage** |
| "Your sites are locked" | A payment failed | Update your payment in **Manage billing** |
| "The AI is not set up yet" | A problem on our side | Contact [support](/support) |

## ChatGPT or Gemini checks fail

Failed runs show **error** in the results table. Hover over it to read the message. To test, go to **Settings > AI prompts** and click **Test ChatGPT** or **Test Gemini**. If a test fails, contact [support](/support), because the AI is ours.

## Search Console problems

| Message | Fix |
|---|---|
| Search Console denied access. Add the service account email as a user on this property. | In Search Console, open **Settings > Users and permissions > Add user**, paste the email, choose **Restricted** |
| Google does not accept this key | Create a new JSON key in Google Cloud and upload it |
| The "type" must be "service_account" | You uploaded the wrong file. Upload a service account key |
| The site check needs Search Console | Connect Search Console first |

Check the property type. A user added to `https://example.com/` does not give access to `sc-domain:example.com`. The **Property** field in **Settings > Search Console** must match where you added the user. See [Search Console](/docs/connections/search-console).

For Google Analytics 4, "Google Analytics denied access" means the account is not a Viewer, or the Google Analytics Data API is off. See [Analytics](/docs/connections/analytics).

## An article needs your decision

A draft moves to **Needs your decision** when the quality check fails more times than **Max rewrites before a human looks** allows. Fix it like this:

1. Open the article and read the quality report. Look at the critical fails first.
2. Find the fail in the table and fix its cause.
3. Click **Rewrite and QA again**. If you only changed a setting, click **Run QA again**.

| Fail | Usual cause | Fix |
|---|---|---|
| Product numbers match the approved facts | A price or limit is missing | Add it to **Approved product facts** in **Settings > Business** |
| Call to action | No call to action is set | Add one in **Settings > CTAs** |
| Reading level | The topic is technical | Raise **Max reading grade** a little in **Settings > QA rules** |
| Privacy and data claims link to your docs | No documentation pages are listed | Add them under **Documentation pages** in **Settings > Business** |
| AI editor: outdated fact | Your facts differ from your website | Click **Check facts against my website** and update them |

Technical findings from site checks start in **Needs your decision** on purpose. Fix the issue on your website, then click **Mark done**. See [Quality check](/docs/pipeline/qa-gate).

## A job stopped or seems stuck

| What you see | What it means | What to do |
|---|---|---|
| A run shows **stopped** | Someone clicked **Stop**. Work saved before that is kept | Start the job again |
| An article is back in **To do** with an error | The writer or quality check hit a problem | Read the error, fix the cause, click **Write now** |
| A job runs for a long time | Finding ideas can take several minutes | Open **Activity > What the app did** and read the log. If nothing moves, click **Stop** and try again |

For screenshot errors, see [Screenshots](/docs/connections/screenshots).

## Still stuck?

Open **Help** and contact support, or use the [support page](/support). Include the full error text from **Activity**.
