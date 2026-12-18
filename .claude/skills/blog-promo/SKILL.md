---
name: blog-promo
description: Turn one AgenticSEO blog post URL into ready-to-post promotion for LinkedIn, X, Reddit, Facebook, Threads, Medium and Blogger. For each platform it writes a title, the body and the blog link, and it renders a 1200x630 cover image. Use when asked to promote a blog post, "make social posts for this article", or given a /blog/ URL to distribute.
---

# Blog promotion agent

Input: a blog URL, for example `https://www.agenticseo.tools/blog/how-to-get-cited-in-chatgpt`.
Output: one folder `promo/<slug>/` containing `cover.png` and `posts.md`, and the same posts in your reply.

Written for: the marketer who will paste these posts onto each platform.

## Steps

1. **Get the article.** The slug is the last URL segment. Read `content/blog/<slug>.md` if it exists (the source of truth). Otherwise fetch the live URL. Note the frontmatter `title`, `description`, `keyword`, the first answer paragraph, and two or three concrete statistics with their sources. Never invent a statistic; only use numbers that appear in the article.

2. **Choose the link.** Use the full canonical URL `https://www.agenticseo.tools/blog/<slug>` in every post. Put the link in the post body, not only in a comment. On X, put it in the first reply if the post runs long.

3. **Write the posts.** Use the article's own angle and voice. Write each platform in its native style:
   - **LinkedIn**: a hook line, then 3 to 5 short paragraphs or bullets with one data point, then the link, then 3 to 5 hashtags. Under 1,200 characters.
   - **X**: one post under 280 characters with the hook and the link. Optionally a thread of 3 to 5 posts where each one carries one tactic.
   - **Reddit**: a plain, non-salesy title that asks or teaches something (not "check out my post"). Body: the useful answer in 4 to 6 short paragraphs, a note that you work on AgenticSEO, then the link. Suggest the subreddit type to post in (for example r/SEO or r/marketing) and check that subreddit's self-promotion rules first.
   - **Facebook**: a friendly 2 to 3 sentence intro, a question, the link.
   - **Threads**: a conversational single post under 500 characters with the link.
   - **Medium**: a short cross-post intro (3 to 4 paragraphs) with a clear title and subtitle, the key takeaway, and a "Read the full guide" link. Medium sets a canonical link, so note that the original is on agenticseo.tools.
   - **Blogger**: a short blog intro (2 to 3 paragraphs) with a title and a "Read more" link to the full post. Add a meta description under 160 characters.

   Give each platform a **Title** (the headline or first line) and a **Body**. Keep the blog link visible and exact in every body. No emoji walls, no fake urgency, no claims the article does not support.

4. **Generate the cover.** Run the renderer with Node 22 (the default shell Node 18 cannot load `sharp`):

   ```bash
   mkdir -p promo/<slug>
   ~/.nvm/versions/node/v22.22.0/bin/node scripts/blog-promo-cover.mjs "<article title>" "promo/<slug>/cover.png" "<short kicker, e.g. AI visibility>"
   ```

   Then read `promo/<slug>/cover.png` to check that the title fits and is readable. If the title wraps badly, shorten the kicker or pass a shorter title (the cover is for social, not the full H1).

5. **Write `promo/<slug>/posts.md`** with this layout, one section per platform, plus the cover path at the top:

   ```markdown
   # Promotion: <article title>
   Link: https://www.agenticseo.tools/blog/<slug>
   Cover: promo/<slug>/cover.png

   ## LinkedIn
   **Title:** ...
   **Body:**
   ...
   ```

6. **Reply** with the same content, plus the cover file path. Say which reading you used if the article was missing locally and you fetched it live.

## Rules

- Every post links to the article, and the link is the canonical `/blog/<slug>` URL.
- Do not publish anything. Posting to platforms is the user's action.
- Do not use the user's name, email or private details in the copy unless the user asks for it.
- If the article has no statistic with a source, write the posts without a number rather than adding one.
