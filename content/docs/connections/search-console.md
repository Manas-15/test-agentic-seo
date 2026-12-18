---
title: Connect Google Search Console
description: Give AgenticSEO read access to your Google search data so ideas, site checks and daily numbers use your real results.
order: 1
---

Google Search Console is a free Google tool that shows how people find your site in Google. It is the most useful connection you can add. With it, the AI sees which searches already bring you visitors and which pages are close to page one. It takes about five minutes. You connect with a "service account", a robot login that can only read your data, so you never share your Google password.

## What you need

- Owner or full access to your site in Search Console.
- A Google account that can use Google Cloud (free).

## Step 1: Create the robot login

1. Open the [Google Cloud console](https://console.cloud.google.com/projectcreate) and create a project, or pick one you have.
2. Go to **APIs & Services > Library**, search for **Google Search Console API** and click **Enable**.
3. Go to **IAM & Admin > Service Accounts** and click **Create service account**.
4. Give it a name such as `agenticseo` and click **Done**. You do not need to give it any roles.
5. Open the new service account and go to the **Keys** tab.
6. Click **Add key > Create new key**, choose **JSON** and click **Create**. A file downloads.
7. Open the file and copy the `client_email` value. It looks like `agenticseo@your-project.iam.gserviceaccount.com`.

> **Warning:** The downloaded file is a secret. Do not email it or share it. AgenticSEO stores it encrypted.

## Step 2: Let it read your Search Console

1. Open [Search Console](https://search.google.com/search-console) and choose your property.
2. Go to **Settings > Users and permissions** and click **Add user**.
3. Paste the email you copied.
4. Choose **Restricted** permission. That is enough.
5. Click **Add**.

## Step 3: Connect it in AgenticSEO

1. In your site, open **Settings**, then the **Search Console** tab.
2. In the **Property** box, check the value. Use `sc-domain:example.com` for a domain property, or `https://example.com/` (with the final slash) for a URL-prefix property.
3. Under **Service account JSON key**, upload the file, or paste its contents.
4. Click **Save**.
5. Click **Test connection**.

> **Tip:** Not sure which type you have? In Search Console, open the property menu. A domain property shows just the domain. A URL-prefix property shows a full address.

## What Search Console is used for

| Where | What it uses |
|---|---|
| Finding article ideas | Searches and pages from the last 28 days |
| Site checks | The last 28 days compared with the 28 days before |
| AI prompts | Searches, to suggest prompts and estimate demand |
| **Visibility > Google search results** | Daily clicks, impressions, click rate and average position. The first update reads 90 days |

Search Console data is 2 to 3 days old, so the app reads up to 3 days ago.

## See your daily numbers

1. Open **Visibility** in the sidebar, then the **Google search results** tab.
2. Read the daily chart for clicks, impressions and position.
3. Click **Show as table** to see the numbers.
4. Read **Pages going up and down**. Switch between **Day over day** and **Week over week**.

The app updates daily by itself. Click **Pull now** to update right away.

## Use the same login for Google Analytics

The same robot login can read Google Analytics 4. See [Analytics](/docs/connections/analytics).

## If something looks wrong

| Message | Fix |
|---|---|
| Search Console denied access. Add the service account email as a user on this property. | Do step 2 again. Check the property type matches where you added the user |
| Google does not accept this key | Create a new key in step 1 and upload it |
| The "type" must be "service_account" | You uploaded the wrong file. Download a service account key |
| The key is missing a part | The file was edited or damaged. Download a new one |
| Enter the Search Console property | Fill in the **Property** box |

> **Note:** A new property can take a few days to collect data. If the test works but the numbers are empty, wait a few days.

More help is in [Troubleshooting](/docs/account/troubleshooting).
