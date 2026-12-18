---
title: Earning trust, one lock at a time
description: A new look, double opt-in email, security fixes, Google sign-in and the first automated tests, from the weeks the pace slowed down on purpose.
chapter: 4
tag: Trust
published: 2026-11-04
updated: 2026-11-27
---

Every hero story has a quiet part, where nobody is cheering and the real work gets done. After the sprint, our hero slowed down on purpose. Its new mission was not to do more. It was to be someone you could count on. This chapter covers Days 15 to 23.

## Day 15: November 4. A fresh coat of paint

We restyled the app in a Buffer-style theme: lighter, with clearer cards and less noise. The draft editor became two columns, the article on one side and its checks on the other, and picked up download and copy buttons.

We also turned website publishing off for the time being. Publishing straight onto a customer's site is the one step that is hardest to take back, so it stayed off until we could do it carefully. It came back later as a proper feature, and you will meet it in the next chapter.

## Day 16: November 5. Checking every lock

Day 16 was about walking around the house and trying every window. Some of what we found was security:

- **Double opt-in.** Newsletter sign-ups are now confirmed by email, and every issue carries a signed unsubscribe link.
- **A sneaky address.** The crawler checker now refuses IPv4-mapped IPv6 addresses, a trick that could be used to point it at internal places.
- **Escaping.** Raw HTML inside an article, and JSON-LD inside script tags, are now escaped, so a crafted draft cannot run code on a page.
- **A color that felt right.** Marketing colors moved to the brand green, unreadable dark calendar cells got fixed, and in-progress states turned blue instead of purple.
- **Tidying up.** The FAQ schema is rebuilt whenever a draft's FAQ is saved, and the newsletter page now describes the newsletter exactly as it works.

## Day 17: November 6. One more way in

Sign-up got another door: Continue with Google, for new accounts and returning ones. We also added Google Tag Manager, behind the cookie banner, so analytics only loads for people who say yes.

## Day 21: November 10. The hero learns to fix its own mistakes

By now the QA gate was so strict that fixing a failed draft by hand had become the slow part. So we started teaching the app to do it for itself: read the QA report, edit the draft, check again. At the same time we added a Jest test suite, so every rule has a test that says what it is supposed to do.

Two small bugs belong here too. Page addresses in social cards were wrong because the base URL was not set from the site address, and we got it wrong once before we got it right. A bug like that is invisible while you work on localhost, which is exactly why tests exist.

## Day 23: November 12. One more round, then a long quiet

The autofix and the tests got one more round on November 12. After that, the workshop went quiet for almost two weeks, with no commits until November 24. Then came the biggest release since the first week. That is the next chapter.
