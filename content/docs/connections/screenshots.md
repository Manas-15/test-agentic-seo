---
title: Screenshots and images
description: Choose how article images are captured, and upload real screenshots of your product for the AI to use.
order: 5
---

Good articles have images. AgenticSEO gets them in two ways. The AI can take a screenshot of any public web page. And you can upload real screenshots of your own product, which the AI uses when an article shows your app. The quality check tests that images exist and have descriptions (alt text).

## Choose a screenshot service

1. Open **Settings**, then the **Data services** tab.
2. Find the card **Screenshots (article images)**.
3. Choose a service.
4. Click **Test** to see a sample image.
5. Click **Save**.

| Service | Cost | Notes |
|---|---|---|
| Built-in (free) | Free | No key and no monthly limit. Hides most cookie banners and chat widgets |
| Microlink | Free for about 50 a day with no key | Add an API key for more |
| ScreenshotOne | Paid (100 free a month) | Strong blocking of ads and cookie banners |
| No screenshots | Free | Articles get no images. The quality check does not require them |

The default is **Built-in (free)**. If the test says the built-in browser could not start, choose Microlink or ScreenshotOne.

## How a screenshot gets into an article

1. The AI names a real public page and describes what the image shows.
2. The app captures that page with your service.
3. The image is placed in the draft, and the description becomes its alt text.

Limits:

- Up to 6 new screenshots per draft.
- A screenshot of the same page from the last 30 days is reused.
- If a capture fails, the image is removed and the reason is added to the writer's notes.

## Upload your own screenshots

Automatic screenshots cannot show your app behind a login. Upload your own instead.

1. In your site, open **Content**, then the **Images** tab.
2. Under **Add screenshots**, choose up to 5 images. Use PNG, JPG, WebP or GIF, up to 5 MB each.
3. Under **What the image shows**, describe each image in detail.
4. Click **Upload**.

The AI reads your description to pick the right image, and it becomes the alt text. A good description:

```
Dashboard: a revenue-by-region bar chart with the follow-up question "Compare with last year" beside it.
```

> **Tip:** Upload 5 to 10 screenshots of your key screens, such as the main dashboard, a settings page and a report. The quality check fails product articles that use none of your images when your library has some.

Removing an image from the library does not break articles that are already published.

## How the quality check treats images

| Check | Rule |
|---|---|
| Images | At least **Min images** (default 1). Set in **Settings > QA rules** |
| Image alt text | Every image needs useful alt text |
| Uses your product screenshots | Product articles must use a library image, if your library has any |

With **No screenshots**, the image check does not block publishing.

## When you publish

Images are saved with each article. For manual publishing, download each image from the article and upload it to your site yourself. See [Publishing](/docs/pipeline/publishing).

## If something looks wrong

| Message | Fix |
|---|---|
| The built-in screenshot browser could not start | Choose Microlink or ScreenshotOne |
| Microlink free limit reached | Add a Microlink API key or use the built-in service |
| Answered HTTP 404 | The AI named a page that does not exist. The image is skipped |
| No ScreenshotOne access key | Add the key or pick another service |
