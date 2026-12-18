# Content brief for the AgenticSEO marketing site (read before you write)

Files that start with `_` are not published.

## 1. Product facts (only claim what is here)

AgenticSEO is a web app. AI agents run a weekly loop for each site:

1. **AI visibility (prompts):** lists the prompts that buyers type into ChatGPT and Gemini. Estimates demand (Google volume from DataForSEO, or Search Console impressions). Maps each prompt to the best page or ticket. Asks ChatGPT (OpenAI API with web search) and Gemini (Google Search grounding) each prompt **several times (runs per prompt, default 5, 1 to 10)**, because AI answers change on almost every run. Shows the **mention rate** (% of runs that name or cite the site), cited runs, competitor share per prompt, and the other domains the AI cites. A prompt counts as "visible" at 50% or more. Gaps become tickets.
2. **Keyword research (weekly):** scores opportunities from Google Search Console, Google Autocomplete (free), Bing Webmaster Tools (free key), DataForSEO (paid, optional), the site inventory and conversions. Writes a brief per ticket.
3. **Writer:** writes an article from the brief. Answer-first, TL;DR, images (screenshots), a CTA. Does not publish.
4. **QA gate:** code checks (reading grade, default 7; em dashes; banned phrases; keyword placement; TL;DR; images; alt text; CTA; placeholder links; minimum words) plus an AI editor review (intent, voice, accuracy against the approved product facts; 8 areas scored out of 40, default pass 32). Fail = rewrite, up to N times (default 3), then "Needs human". Claims not in the approved facts fail.
5. **Publish:** only QA-passed drafts. Targets: WordPress, Ghost, Webflow, Shopify, GitHub static site, custom webhook, or manual. Live or draft. Auto-publish on or off.
6. **Audits (weekly):** last 28 days vs the 28 days before. Drops, page-2 rankings, low CTR, new queries → improvement tickets.
7. **Conversions:** PostHog or Google Analytics 4. Pages in converting sessions are ranked first.
8. **Search performance (daily):** Search Console clicks, impressions, CTR, position per site and page; movers day over day and week over week.
9. **Distribution on X:** a thread and up to 4 posts per article in the brand voice, checked, approve-first or auto-post, through the customer's own X app.
10. **Lessons:** business, writer, QA and research lessons go into every agent prompt.
11. **Review links:** share a draft with a reviewer through a link (no account needed).
12. **AI usage page:** tokens and searches per job, ticket and day.
13. **Multi-site:** one account, many sites. Tenant keys are encrypted (AES-256-GCM).

**AI included:** AgenticSEO runs the AI for every plan (writer, briefs, QA and the ChatGPT and Gemini checks). Customers do not add an AI key or pay an AI bill. Connections such as Search Console, analytics, the CMS and X use the customer's own accounts.

**Do not claim:** Perplexity, Claude, Copilot or Google AI Overviews tracking (not built yet; you may say "on the roadmap"); team seats or roles; white-label; outreach; Reddit monitoring; SOC 2; customer counts, testimonials, logos or result numbers; guaranteed rankings or citations.

## 2. Plans (AI included, monthly price)

| Plan | Price | Credits | Sites |
|---|---|---|---|
| Free | $0, no card needed | 50 credits, valid for 7 days from sign-up, given once | 1 |
| Starter | $49 per month, billed monthly | 150 credits a month | Any number |
| Pro — **Recommended** | $69 per month, billed monthly | 300 credits a month (twice Starter) | Any number |

Credits are one pool shared by all of a user's sites and every feature. 1 credit checks one prompt in ChatGPT and Gemini. 10 credits write one new article (brief, draft, QA and rewrites). Keyword research, site audits, Search Console pulls and revising a draft with review notes are free. 150 credits equal 150 prompt checks or 15 articles; 300 credits equal 300 checks or 30 articles. Monthly credits reset on renewal and do not roll over. If an article stops before a draft is saved, its credits are returned. Free includes ChatGPT and Gemini prompt checks, a QA gate, and publishing to WordPress or by hand. Starter adds weekly audits and daily Search Console trends. Pro adds room for weekly articles on several sites. Prices are in USD, before tax. Do not state per-plan prompt, run or article limits.

AI is included in the price. 14-day money-back on the first payment (see refunds policy).

## 3. Market prices (checked October 2026; always say "check the vendor site for current prices")

| Tool | Type | Price |
|---|---|---|
| Profound | Tracking + "AI Marketer" agents, enterprise | Trial; main plans not public |
| Peec AI | Tracker | Starter/Pro/Advanced, amounts not public on its page |
| Otterly.AI | Tracker + GEO audit | $29 / $189 / $489; Gemini, AI Mode, Claude are paid add-ons |
| AthenaHQ | Tracker + optimization agent | Free tier; Starter $295 |
| Scrunch | Tracker + AXP | $300 ($250 yearly) / $500 ($417 yearly) |
| Ahrefs Brand Radar | AI mentions + share of voice | Custom prompts from €47; AI index from €179 |
| Semrush AI Visibility Toolkit | Tracker | $99 (25 prompts) |
| Semrush One | SEO + AI suite | $139 / $199 / $299 |
| Writesonic | GEO tracking + writer | $79 / $199 / $399 (yearly) |
| AirOps | Content agents | Solo free start; Pro and Enterprise not public |
| Surfer | Editor + AI Tracker | $49 to $299 (yearly); AI Search Analytics $82 |
| HubSpot AEO | Tracker | $50 |
| Wellows | Tracking + drafts | $97 / $297 / $497 |
| TrendlyAI | Tracker + fix drafts | $19 / $49 / $149 (monthly); 7-day trial |
| Rank Prompt | Tracker + autopilot | Free; $39 / $71 / $119 / $239 (billed yearly) |
| LLMrefs | Keyword-based tracker | $79 (limited-time); 7-day trial |
| Am I On AI? | Tracker + action items | $100 / $349 / $2,500 |
| Waikay | Tracker + fact checks | $24.95 / $69.95 / $199.95 |
| Rankscale | Tracker for agencies | €99 / €229 / €385 / €780 |
| Xicmo | Agent suite (SEO, GEO, outreach) | $49 / $159 / $199 |
| AmICited | Tracker + AI articles | €50 / €120 / €500 (excl. VAT) |
| chatbeat | Tracker + wrong-claim flags | $99 / $249 / $599 |

## 4. Research facts you may cite (give the source name in the text)

- Seer Interactive: 87% of SearchGPT citations matched Bing top results.
- Ahrefs (75k brands): branded web mentions correlate 0.664 with AI Overview visibility.
- Ahrefs: only about 11% of domains are cited by both ChatGPT and Perplexity.
- Semrush (325k prompts) and Peec: Reddit is a top cited domain in AI search.
- GEO-bench paper (KDD 2024, arxiv 2311.09735): adding statistics, quotes and sources raised visibility up to 40% in tests; keyword stuffing lowered it.
- Ahrefs: ChatGPT cites newer pages than Google organic results.
- Ahrefs matched test: schema markup had no clear effect on AI citations. SE Ranking (300k domains): llms.txt showed no clear effect. Google: no special files needed for AI features.
- SparkToro/Gumshoe: the same prompt gave the same brand list in fewer than 1 in 100 runs.
- Seer B2B case: ChatGPT traffic converted at 16% vs 1.8% organic. Ahrefs: 0.5% of sessions from AI gave 12.1% of sign-ups.

## 5. Writing rules

- Plain English, short sentences, active voice, reading grade 7 to 9. No "delve, unlock, harness, game-changer, seamless, robust, cutting-edge, in today's fast-paced world".
- No em dashes (—). Use commas, colons or full stops.
- Answer first: the first paragraph answers the title question in 2 to 3 sentences (AI engines quote this).
- Use H2/H3 headings that are questions or clear labels, tables for comparisons, numbered lists for listicles.
- Be fair to competitors. Give each one a "Best for" and real limits. Where AgenticSEO is in a list, say "(our product)" and do not rank it first unless the criteria clearly make it first; explain why.
- Every article ends with an FAQ (in frontmatter, 3 to 5 items) and links to 2 to 4 related pages from the slug list.
- Put CTAs as markdown links to `/waitlist` or `/pricing`. The page template adds CTA boxes, so use at most 2 in the body.
- Never invent statistics, quotes, customers or prices.

## 6. File format

Markdown file with frontmatter between `---` lines. One `key: value` per line. Strings need no quotes. Arrays and objects are one-line JSON.

```
---
title: 12 Best AI Visibility Tools in 2026 (Tested Against Real Prompts)
description: One sentence, 140 to 160 characters, with the main keyword.
date: 2026-10-20
updated: 2026-10-25
author: AgenticSEO Editorial Team
pillar: tools
type: listicle
keyword: best ai visibility tools
tags: ["AI visibility", "GEO", "tools"]
featured: true
faq: [{"q": "Question?", "a": "Answer in 1 to 3 sentences."}]
---

Body in markdown (start with the answer paragraph; do not repeat the H1 title).
```

Tokens for legal pages, replaced at render: `{{company.name}}`, `{{company.legalName}}`, `{{company.address}}`, `{{company.email}}`, `{{company.privacyEmail}}`, `{{company.jurisdiction}}`, `{{company.url}}`, `{{company.hosting}}`.

## 7. Site map and slugs (link only to these)

- `/`, `/pricing`, `/waitlist`, `/blog`, `/alternatives`, `/docs`
- Pillars: `/blog/category/ai-visibility`, `/blog/category/tools`, `/blog/category/saas-seo`, `/blog/category/analytics`, `/blog/category/content-automation`
- Blog (`/blog/<slug>`):
  - tools: `best-ai-visibility-tools`, `best-geo-tools-that-write-content`, `cheap-ai-visibility-trackers-for-solopreneurs`, `best-ai-seo-writing-tools-with-fact-checking`
  - ai-visibility: `what-is-generative-engine-optimization`, `how-to-get-cited-in-chatgpt`, `ai-search-ranking-factors`, `why-ai-answers-change-mention-rate`
  - saas-seo: `comparison-page-templates-for-saas`, `how-saas-companies-get-recommended-by-ai`
  - analytics: `track-ai-referral-traffic-ga4`, `search-console-reports-to-check-weekly`
  - content-automation: `weekly-seo-content-workflow-solo-founder`, `ai-content-qa-checklist`
- Alternatives (`/alternatives/<slug>`): `profound`, `peec-ai`, `otterly`, `athenahq`, `scrunch`, `semrush-ai-toolkit`, `ahrefs-brand-radar`, `writesonic`, `surfer`, `airops`, `wellows`, `trendlyai`, `rank-prompt`, `llmrefs`, `am-i-on-ai`, `waikay`, `rankscale`, `xicmo`, `amicited`
- Docs (`/docs/<section>/<slug>`):
  - get-started: `introduction`, `quickstart`, `bring-your-own-key`, `how-it-works`
  - ai-visibility: `prompts`, `mention-rate`, `competitors`, `gap-tickets`, `prompt-library`
  - pipeline: `keyword-research`, `writer`, `qa-gate`, `publishing`, `audits`, `lessons`, `review-links`
  - connections: `search-console`, `analytics`, `keyword-sources`, `serp`, `screenshots`, `cms`, `x`
  - account: `plans-and-billing`, `ai-usage`, `troubleshooting`, `faq`
- Legal (`/legal/<slug>`): `terms`, `privacy`, `cookies`, `acceptable-use`, `refunds`, `dpa`, `subprocessors`, `security`
