---
name: journey
description: Write or update the AgenticSEO journey (content/journey, shown at /journey). Use when asked to write the journey, add a chapter, add days to the story, or bring "where we are now" up to date.
---

# Journey

The public page `/journey` is the product story in our own words, day by day from Day 0. It is not the changelog: the changelog lists what shipped per release, the journey tells why and what we learned. Never edit the page code to add content; edit the files in `content/journey/`.

- [page.tsx](../../../src/app/(marketing)/journey/page.tsx) lists the chapters as a timeline.
- [[slug]/page.tsx](../../../src/app/(marketing)/journey/[slug]/page.tsx) shows one chapter with an "On this page" list of its days.
- `getJourneyChapters()` in [content.ts](../../../src/lib/content.ts) reads the files.

## Facts first

Day 0 is **2026-10-20**, the first commit. Day N is N days after that date. Never invent dates or numbers. Before writing:

1. Read the history: `git log --reverse --format='%ad|%h|%s' --date=short`.
2. Find the last day already covered (the last `## Day` heading of the newest chapter) and read only commits after it.
3. Check any count, price or plan against the code (`src/lib/plans.ts`, `content/`), not memory.

If a stretch of days has no commits, say so in a line rather than skipping silently.

## File format

One file per chapter: `content/journey/NN-slug.md` (the number sorts the file; the URL is the slug without it).

```
---
title: Chapter title (plain, no colon)
description: One sentence: the story of ... (shown on the list card and in search)
chapter: 6
tag: Origin | Product | Experience | Trust | Now | ...
published: 2026-11-30
updated: 2026-11-30
---

A short story setup, one opening paragraph, no heading

## Day 40: December 2. What happened, in a few words
```

- Every `## Day N: Month D. Title` heading is one entry and one line in "On this page". Keep that exact shape; the list card derives "Day 2 to Day 5" from the first and last headings.
- A busy day may have two headings with the same day number and different titles.
- Open a chapter with a short story setup (a want, a problem or a "once upon a time"), not a summary.
- Add the new chapter's day entries to the newest chapter if it is still open; start a new chapter for a new theme.
- When a chapter is the "Now" chapter, end it with a **Where we are now** section and what we have not done yet. Move that section to the new last chapter when you add one, and set the old one's tag to what it was about.
- Set `updated` to today whenever you touch a chapter.

## Voice

Write it as a Pixar-style story in **American English** (color, center, recognize, program).

- AgenticSEO is the hero; "we" are the friends who build it. Use the story spine across the chapters: once upon a time, every day, until one day, because of that, until finally. Each chapter opens on a small want or problem and each day shows what the hero tried, what went wrong and what it learned.
- Warm, simple, short sentences. A little humor and heart are welcome; hype, jargon and invented drama are not. Every claim stays a real fact from the history. Honest beats polished, and low points (a bug, a reverted idea) are part of the story.
- No em dashes, no commit hashes or ticket ids.
- Leave out admin-only work (admin panel, admin emails and alerts, internal budgets, tooling), as the changelog skill does.
- Link to docs, blog or the changelog with relative paths: `[text](/docs/...)`.

## After editing

1. `npx tsc --noEmit -p .`
2. Open `/journey` and one chapter and check the list, the day count and the "On this page" list.
3. Do not commit unless asked.
