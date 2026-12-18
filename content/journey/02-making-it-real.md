---
title: Learning to stand on its own
description: Plans, passwordless sign-in, free tools and the first one-click fixes: the days our hero stopped being a prototype and started meeting real people.
chapter: 2
tag: Product
published: 2026-10-26
updated: 2026-11-27
---

Our hero had a loop, a door and a lot of heart. But a stranger who walked in needed three more things: a way to pay, a way to get help, and a reason to trust it. This chapter covers Days 6 to 8, three days of small decisions that made a big difference.

## Day 6: October 26. The bug that taught us humility

Our hero wanted to look good, so we gave it cover images and a cover picker. We gave it a draft editor too, so a person could fix a draft by hand instead of only sending it back to the writer.

Then, like in every good story, something went wrong. The AI provider started rejecting our requests with a 400 error. The culprit was tiny: we had put two cache settings in the wrong order. One line fixed it. The lesson stuck: an agent app lives or dies on the small details of the calls it makes.

That day we also wrote the first QA guidance, so a failed check would tell you what to do next, not just that you had failed.

## Day 7: October 27. The big day for opening doors

Day 7 was our busiest day yet, and everything pointed the same way: *let people in.*

- **Free tools.** A page checker and a buyer-question finder, open to anyone with no account. Try before you trust.
- **Plans.** A free plan and one per-site paid plan, with the price and limits spelled out plainly on the pricing page.
- **Sign-in.** Passwordless, so there is no password to forget or leak.
- **Support.** Support tickets, a newsletter and email that works with more than one provider, so help could always find its way home.
- **One-click fixes.** When QA flagged a problem, the report could now suggest a fix and insert it into the draft with one click.

We also made a big choice about who we were building for. The first version asked customers to bring their own AI key. That is fine for tinkerers. But we wanted to help people who want results, not another account to manage. So we rewrote the marketing, docs and legal pages to say it plainly: the AI is included.

## Day 8: October 28. Is anybody out there?

A page that Google has not indexed cannot be named by anyone. So our hero learned to ask the hardest question: *does Google even know I exist?* It built an indexing check that reads Search Console and sorts problems into technical ones and content ones.

Then we spent the rest of the day making it honest and kind:

- "Google does not know this URL yet" got its own section with plain steps, because it is a different problem from a page that was seen and turned down.
- We explained why the counts in the app and in Search Console never quite match, and checked the most important pages first, in batches.
- We fixed a sync failure on duplicate page paths, and a Delete site button that did not confirm properly.

We also added a 30-day content calendar. And that morning we had tried a sign-up waitlist, and by afternoon we took it back out. Closing the door cost us more than it protected, and noticing that quickly was the right call.
