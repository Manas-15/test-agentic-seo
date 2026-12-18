---
title: Google indexing
description: Find the pages Google has not stored yet, see why, and fix or hand off each one.
order: 11
---

A page that Google has not indexed cannot appear in search results. This page lists your pages that Google has not indexed yet, taken from Search Console, and says what to do about each one. In the left sidebar, open **Visibility**, then the **Google indexing** tab.

This page needs [Search Console](/docs/connections/search-console) to be connected.

## Check your pages

1. Click **Check pages now**.
2. Leave the page if you like. The check runs in the background.
3. Come back and read the results as they appear.

Each run checks the next batch of up to 40 of your most important pages, by impressions. A page is not checked again within 24 hours, so a large site takes several runs.

## The groups

The tiles at the top count your pages in each group, and the cards below explain each problem and give a fix.

- **Technical: send to developers**: something blocks Google, such as a robots.txt rule, a noindex tag or a server error. A developer fixes these.
- **Content: write a ticket**: Google can read the page but chooses not to store it, for example because it is thin or a near copy. A writer fixes these.
- **Not found by Google yet**: Google does not know the address. This is not an error on the page. Submit your sitemap and link to the page from other pages.
- **Needs a look**: the check could not decide. Open the page yourself.

Pages that are fine are counted under **Indexed**.

## Act on a problem

- For a content problem, click **Create a content ticket**. The app adds a high-priority refresh ticket to the [article plan](/docs/app/ticket-board).
- For technical problems, click **Send N to developers**. The app emails the page and the fix for every technical problem that was not sent yet. Each one is then marked **Sent to developers**.

> **Note:** **Send N to developers** needs a developer email address and email sending to be set up by whoever runs the app. If you see an error, ask them.

After a fix, click **Check pages now** again to confirm.

> **Note:** Search Console's own Page indexing report counts every page it knows about, so its totals can be higher than the list here.
