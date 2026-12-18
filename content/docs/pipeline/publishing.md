---
title: Publishing
description: How a finished article gets onto your website: send it to WordPress, or copy it in yourself.
order: 5
---

Only drafts that pass the quality check can be published, and nothing goes live without you. A passed draft waits in **Ready**. From there you send it to WordPress, or copy it into your website yourself.

## Pick how you publish

Open **Settings**, then the **Publishing** tab, and choose where finished articles go. AgenticSEO can send articles to WordPress. For any other website, you publish by hand.

## Connect WordPress

1. In WordPress, open **Users > Profile** and scroll to **Application Passwords**.
2. Type "AgenticSEO" as the name and click **Add New Application Password**.
3. Copy the password. WordPress shows it once.
4. In AgenticSEO, open **Settings > Publishing** and choose **WordPress**.
5. Enter your site address, your username and the password.
6. Click **Test connection**, then **Save**.

The password is stored encrypted. It is not your login password, and you can cancel it in WordPress at any time. Use a user with the **Editor** or **Administrator** role. An Author can save drafts but cannot publish.

## Send an article to WordPress

1. Open **Content** and click a ticket in **Ready**.
2. Read the draft once.
3. Under **Send to WordPress**, click one of:
   - **Save as draft in WordPress**: puts it in WordPress unpublished, with images in your media library. Check it there, then publish from WordPress.
   - **Review and publish**: makes it live after you confirm.

> **Tip:** On the **Content** board you can also drag a card from **Ready** to **Published** to publish it.

Every try is listed under **Content > Publishing**: what was sent, when, the result and a link to the post. If WordPress refuses, you see the reason and the article stays in **Ready** so you can fix it and try again.

### Improving a page that is already live

A **Refresh** ticket replaces a page you already have. AgenticSEO finds the page in WordPress from its address and updates it. **The address does not change**, so the page keeps its rankings. WordPress cannot hold a separate draft of a live page, so read the draft in AgenticSEO first, then click **Review and update the live page**. WordPress keeps the old text in its revisions.

If the page cannot be found, nothing is changed. You can clear the **Page to improve** address to publish it as a new post, or publish by hand.

### What is sent

The title, article text, images, excerpt, Google description and page address. The cover image becomes the featured image. WordPress uses its default category, and categories and tags are not set.

### If the connection test fails

If WordPress says it "did not receive the sign-in", your host is removing the sign-in header. Ask your host to allow the `Authorization` header. If you cannot, choose **Login password (fallback)** under "How should we sign in?" and enter your WordPress login password. This does not work with two-step login, and it is more powerful than an application password, so use a user with only the Editor role.

## Publish by hand

Use this for any site that is not WordPress.

1. Open the ticket and read the draft.
2. Click **Copy or download**. Choose **Copy for my website editor** (works in WordPress, Webflow, Wix and most editors), **Copy as Markdown**, or save a file.
3. Paste it into your website and publish.
4. Back on the ticket, under **Mark as published**, enter the **Live URL** and click **Mark published**.

> **Note:** Images load from AgenticSEO until your site hosts them. Download each image from the ticket and upload it to your website too.

## Related

- [Share a draft for review](/docs/pipeline/review-links)
- [Quality check](/docs/pipeline/qa-gate)
