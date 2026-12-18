# AgenticSEO: AI visibility market and feature research

Date: 2026-10-25. Sources: Futurepedia SEO category (98 tools, 9 pages), vendor pricing pages, Ahrefs, Semrush, Seer, SE Ranking, SparkToro and Reddit. Most GEO data comes from vendors that sell GEO tools. Use it as direction, not as proof.

## 1. Market

### 1.1 Futurepedia

- Futurepedia has no separate GEO or "AI visibility" category. Its SEO category is "AI SEO & AEO tools".
- About 75% of the 98 tools are AI writers. Only about 8 tools track AI answers: HubSpot AEO, HubSpot AEO Sensor, Semrush One, Semrush AI Visibility Toolkit, Wellows, chatbeat, Lucid Engine and AI Commerce Visibility.
- Only Wellows says that it tracks AI citations and also writes content.
- The leading GEO trackers (Profound, Peec AI, Otterly, AthenaHQ, Scrunch) are not on Futurepedia. A Futurepedia listing for AgenticSEO is cheap and has little competition.

### 1.2 Segments

| Segment | Examples | What they do | Gap |
|---|---|---|---|
| Pure trackers | Peec AI, Otterly, Scrunch, Ahrefs Brand Radar, Semrush AI Toolkit, chatbeat, HubSpot AEO | Dashboards, prompts, share of voice, cited sources | A human must do all the work |
| Content generators | Drafthorse, SEOZilla, Machined, SEOWriting AI | Write and publish in volume | Do not measure AI citations. No fact check |
| Trackers that start to act | AthenaHQ, Writesonic, Surfer, Wellows | Tracking plus an editor or a draft agent | WordPress only, or full features only on Enterprise. No strict QA gate |
| Full loop, enterprise | Profound, AirOps | Measure, create, publish, refresh | Demo-led sales. Main plans show no price |

### 1.3 Price bands (monthly)

| Band | Tools |
|---|---|
| Under $100 | Otterly Lite $29, HubSpot AEO $50, Ahrefs Custom Prompts €47, Writesonic $79, Semrush Toolkit $99 |
| $150 to $500 (main band) | Otterly $189 / $489, AthenaHQ $295, Scrunch $300 / $500, Writesonic $199 / $399, Wellows $297 / $497, chatbeat $249 |
| $400 to $1,000+ or custom | Profound Enterprise, AirOps Pro, Goodie (not verified), Bluefish |

Most tools charge per prompt and per AI engine. Extra engines are paid add-ons.

### 1.4 Messaging that competitors use

- Headlines: "Get cited", "Win AI answers", "See and improve how AI recommends your brand", "Fix it with AI agents".
- Outcome words: visibility, share of voice, cited, mentioned, recommended, AI leads.
- Best proof: conversions from AI traffic (sign-ups, demos, deals), not visibility scores. Examples: Clerk "9x sign-ups from AI search" (Scrunch), Chatarmin "demo rate from ChatGPT 1% to 10%" (Otterly).

### 1.5 Gaps that AgenticSEO can own

1. **Closed loop at a small-team price.** No tool in the $150 to $500 band clearly does measure, write, QA, publish and measure again, with more than one CMS. AgenticSEO does this now.
2. **Quality as a feature.** Generators sell volume. Trackers do not write. No competitor sells "every claim checked against your approved facts".
3. **AI answers plus Google data in one place.** AgenticSEO already joins ChatGPT and Gemini checks with Search Console and DataForSEO.
4. **Conversions, not mentions.** Competitors use conversion stories as proof, but few measure conversions. AgenticSEO ranks work by pages that convert (PostHog or GA4).

## 2. How AI engines choose sources

| Action | Effect | Evidence |
|---|---|---|
| Brand mentions on other sites | Strongest correlation with AI Overview visibility (Ahrefs, 75k brands, 0.664) | Medium |
| Presence in "best X" lists | Lists are a large part of the pages that ChatGPT cites | Medium to weak |
| Reddit and communities | Reddit is the most cited domain in ChatGPT Search, AI Mode and Perplexity | Medium |
| Statistics, quotes, sources, clear text on the page | Up to 40% more visibility in GEO-bench. Keyword stuffing decreases it | Strong (lab test) |
| Fresh content | ChatGPT cites newer pages than Google organic results | Medium |
| Bing index and AI crawlers allowed in robots.txt | Necessary. ChatGPT citations match Bing top results 87% of the time | Strong (Google), medium (Bing) |
| Schema | No direct effect on citations | Strong |
| llms.txt | No effect (300k domains) | Strong |

**Important for the product:** AI answers change on almost every run. The same prompt gave the same brand list in fewer than 1 of 100 runs (SparkToro). Only "% of runs where the brand appears" is stable. AgenticSEO now asks each prompt once per week. This gives noisy results.

**Conversions:** AI referral traffic is small, but it converts better than organic traffic. GA4 often records it as "direct", so reports undercount it.

## 3. Needs of each user group

| Group | Main job | Main pains | Price expectation (inference) |
|---|---|---|---|
| Solopreneurs | "Tell me if ChatGPT recommends me, and do the fix for me" | Tools cost too much, manual checks take too long, they do not know what to fix | $29 to $79 |
| Marketing teams | Prove AI visibility and ROI to leadership | Unstable data, broken attribution, approvals, brand safety, many brands | $400 to $1,500+, annual |
| SaaS builders | Be in the answer to "best X for Y" and "alternatives to Y" | Third-party lists decide the answer, weak G2 and Reddit presence, old docs and pricing give wrong AI facts | $99 to $299 |

## 4. Recommended features

The table shows what AgenticSEO has now. S = solopreneurs, M = marketing teams, B = SaaS builders.

### Must-have

| # | Feature | For | Status now | Why |
|---|---|---|---|---|
| 1 | Repeated prompt runs: ask each prompt 5 to 10 times and report "% of runs mentioned" | S M B | One run per prompt per week | Single runs are noise. This is the base metric |
| 2 | More engines: Perplexity, Google AI Overviews / AI Mode, Claude | S M B | ChatGPT and Gemini only | Engines cite different sources (only about 11% overlap) |
| 3 | Citation source gap map: the URLs that the AI cites when competitors appear and you do not, typed as list, Reddit, review site or own page | S M B | Competitor share only | Turns tracking into actions. Off-site mentions matter most |
| 4 | Citable rewrite mode: add statistics, quotes, sources, direct answers and fresh dates to existing pages, through the QA gate | S B | Writer makes new pages; audit refreshes Google drops | Strongest on-page evidence (GEO-bench). Main gap in trackers |
| 5 | AI crawler and Bing check: robots.txt for OAI-SearchBot, PerplexityBot, ClaudeBot, Google-Extended; Bing index; IndexNow on publish | S M B | Bing Webmaster key is a keyword source only | Necessary, cheap, strong evidence |
| 6 | AI referral attribution: GA4 / PostHog channel for chatgpt.com, perplexity.ai, gemini, copilot, with conversions | S M | Conversions by page, not by AI source | Shows ROI. Fits the conversion focus |

### Should-have

| # | Feature | For | Why |
|---|---|---|---|
| 7 | Outreach list: authors of "best X" lists that AI cites, with draft pitches. A human sends each pitch | B S | Off-site mentions have the strongest correlation |
| 8 | Reddit and community monitor: cited threads with suggested replies. A human posts | B | Reddit is the most cited domain. Auto-posting causes bans |
| 9 | Brand accuracy audit: flag wrong prices or features in AI answers, compared with approved facts | M B | Approved facts already exist in the app |
| 10 | Alerts: visibility drop, competitor gain, negative answer (email) | M | Teams need to know without logging in |
| 11 | Comparison, alternatives and integration page templates | B | Main SaaS prompts |
| 12 | Roles, approvals, audit log, executive PDF report | M | Needed to sell to teams |

### Nice-to-have

| # | Feature | For | Note |
|---|---|---|---|
| 13 | AI crawler log analysis | M | Useful, but log access is difficult |
| 14 | White-label reports and multi-client view | Agencies | The app is already multi-site |
| 15 | Prompt discovery from Search Console and "People Also Ask" | S M B | Partly done |
| 16 | Schema and llms.txt generator | All | Hygiene only. Do not market them as citation levers |

### Suggested build order

1, 5, 3, 4, 6, then 9, 2, 10, 11, 12, 7, 8.

## 5. Pricing suggestion

- **Solo, about $49:** 1 site, 25 prompts with repeated runs, bring your own AI key, full loop.
- **Growth, about $199:** 3 sites, 100 prompts, all engines, gap map, alerts.
- **Team / Agency, about $499+:** more sites, roles, approvals, white-label reports.

These prices are inferences from the market bands, not survey data.

## 6. Changes to the marketing page (src/app/page.tsx)

- New headline: "Get cited and recommended in ChatGPT and Gemini. Every week."
- New sections: problem, 8-step loop, comparison with trackers and AI writers, one block for each user group, FAQ, final call to action.
- Every claim matches a feature in the app now. The page shows no testimonials, logos or result numbers, because we have no proof yet. Add them when the first customers have results.

## 7. Not verified

Peec, Profound and AirOps prices; Goodie features; Claude's search source; the effect of FAQ format and entity consistency; any measured effect of a company's own comparison pages on AI recommendations.
