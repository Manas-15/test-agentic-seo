---
title: The writer who learned to listen
description: Credits billing, a simpler app, rewrites that fix only what QA names, WordPress publishing and competitor keywords, and where our hero stands today.
chapter: 5
tag: Writing
published: 2026-11-24
updated: 2026-12-03
---

Here is the part of the story where the hero finally understands what it has been trying to learn all along. A writer who gets feedback and rewrites everything from scratch is not listening. A writer who changes exactly what the editor asked for, and leaves the good parts alone, is. This chapter covers Days 35 to 38. The story keeps going in the next chapter.

## Day 35: November 24. A bigger, simpler house

After two quiet weeks, one big release arrived:

- **A security upgrade.** Next.js moved to the patched 16.4.6, because the version we ran had a published security advisory.
- **A simpler app.** The sidebar shrank to six menus: Home, Articles, Results, Activity, Settings and Help. Articles, Results and Activity use tabs, and old links still work. The home page now shows your next step, three numbers and your setup progress.
- **Credits instead of per-site billing.** Free gives you 50 credits to use in 7 days. Starter is $49 a month with 150 credits, and Pro is $69 with 300. A prompt check costs 1 credit and a new article costs 10. Revising a draft is free, and failed work is refunded.

Why credits? A per-site price punished the people who used the product least and hid the real cost from the people who used it most. Credits felt fairer.

## Day 35: November 24. An editor with a plan

The same day, QA stopped just pointing at problems and started helping fix them. A rewrite now starts from the current draft and its QA fixes, not from a blank page. We added:

- an **autofix** that removes writer notes and splits long paragraphs, showing the start and end of each one so you can see where it split;
- a link check that turns links outside the brief's allowed list into plain text;
- **approved facts** that win over the draft: when you change a fact, the brief and draft are rewritten to match;
- a **drag-and-drop board**, so tickets move between columns the way your hands expect.

## Day 36: November 25. Fixing only what needs fixing

We changed the rewrite into a patch. Instead of regenerating the whole article, the writer edits only what QA named, and code puts screenshots, alt text and locked titles back exactly as they were. The rewrite finally stopped undoing its own earlier fixes.

We made the scoring fairer, too. Images, calls to action and schema sit at 4 out of 5 when the code checks pass. A blog cover or an unavailable screenshot no longer counts against a draft, and refreshing a product page does not demand a new cover. Deleted pages (404 and 410) drop out of the overlap check. A Delete article button arrived, along with dark-mode fixes for the marketing pages.

## Day 37: November 26. A day full of firsts

Day 37 was the busiest since the opening week:

- **Publish to WordPress.** Send an article as a draft, publish it, or update the live page, with a history of every publish in the site's publishing settings. The feature we paused on Day 15 came home.
- **Competitor keywords.** Find keywords your competitors rank for and you do not, refreshed monthly, with a table on the Keywords page and one-click tickets.
- **Eight more comparison pages:** TrendlyAI, Rank Prompt, LLMrefs, Am I On AI?, Waikay, Rankscale, Xicmo and AmICited.
- **A longer onboarding,** with competitor and plan steps, a site audit, content review and platform detection.
- **Tougher AI calls.** They now retry when a provider is rate limited, overloaded or the network drops, and they stop cleanly when you stop a job.
- **A new logo and site header,** an animated Search Console chart on the home page, and friendly error, not-found and loading screens.

We also spent most of the afternoon on one stubborn puzzle: the locked title. People write "keep this title" in a hundred different ways, and a QA report from an earlier run can lock one too. The checks now recognize a locked title from many wordings, so the keyword checks stop arguing with it.

