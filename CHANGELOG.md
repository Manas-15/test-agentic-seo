# Changelog

All notable changes to AgenticSEO are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

This file is generated from git commit subjects by `scripts/changelog.mjs`. Each change lands in one section: **Added** for a new feature, **Fixed** for an issue that was addressed, **Changed**, **Removed** or **Deprecated**. Start a commit subject with the verb (`Add ...`, `Fix ...`, `Remove ...`) or a type prefix (`feat:`, `fix:`), and it reads correctly here without editing.

To cut a release, run `npm run release -- <version>`.

## [Unreleased]

_Nothing yet._

## [0.9.0] - 2026-12-17
<!-- release: 0.9.0 commit:0f478be -->

### Added

- Browse every free tool, with how each works and answers to common questions, on the [All free tools page](/tools) ![All free tools page with check, build and test sections for AI search](/changelog/all-free-tools.png)
- Sign in with Google One Tap on the [log in page](/login)
- Get a sign-up prompt with a closing call to action when your free checks run out
- Ask AI about AgenticSEO from the footer of the marketing site
- See competitor share in [prompt visibility](/docs/ai-visibility/competitors)
- Download the [AI visibility report](/tools/ai-visibility-report) as a PDF

### Changed

- Run keywords before each AI prompt check
- Rename the AI visibility checker to the report, and add on-page SEO checks across pages
- Base the overall score on prompt visibility, competitors, AEO, GEO and SEO
- Show prompts where AI does not name your business, with competitors and the answers it gave
- Count llms-full.txt as present when only its body is slow to load
- Treat slow optional files as missing instead of failing the check
- Allow up to 60 seconds for the site response, robots.txt and page body, and explain timeouts
- Show a loader on the checking button while a check runs
- Add a Google user data section to the [privacy policy](/legal/privacy), and update the legal pages with the support email and Google data retention
- Run the first AI prompt check automatically when you set up a site, including sites added from the Sites page
- Add chapter 9 of the [journey](/journey), covering Day 55

### Fixed

- Fix a 60-second timeout that cut off slow site checks

## [0.8.0] - 2026-12-14
<!-- release: 0.8.0 commit:9e44e53 -->

### Added

- See what is planned and what has shipped on the [public roadmap](/roadmap), laid out as a card board with status tabs ![Public roadmap card board with Planned, In progress and Shipped tabs](/changelog/roadmap-board.png)

### Changed

- Check more sections in the free [AI visibility checker](/tools/ai-visibility-check), with icons, progress rings and metric tiles
- Let invited people create their account from the invite email
- Only existing accounts can sign in; everyone else is sent to the waitlist
- Switch the ChatGPT default model to gpt-6.2-sol
- Show notifications in the top-right corner, in success, info and danger colours
- Move the settings icon beside the theme switch in the top bar
- Article covers pick up your site's theme colour, and existing pages get a hero image
- Keep the title and meta description of pages that already have traffic or rankings
- Each article gets one TL;DR, and duplicate sections are removed before saving
- Set the weekly run time to the minute, in UTC
- Default articles to a 1600-word minimum and a 05:00 UTC schedule hour
- Add chapter 8 of the [journey](/journey), covering Days 49 to 52

### Fixed

- Stop prompt checks for an engine after a key or billing error
- Fix ChatGPT checks and visibility scores
- Fix the notification message display
- Fix the roadmap layout width

## [0.7.0] - 2026-12-11
<!-- release: 0.7.0 commit:3b4a0be -->

### Added

- Invite teammates to a site from Settings > Members, as Admin or Member. They accept from an emailed link, then log in with a code
- Check how visible your brand is in AI answers with the free [AI visibility checker](/tools/ai-visibility-check) ![Free AI visibility checker page with a website field and readiness checklist](/changelog/ai-visibility-checker.png)
- Add a [services page](/services) with team logos and FirstIndex and Manicule comparisons ![Services page with the teams AgenticSEO works with and their visibility scores](/changelog/services-page.png)
- Create a GitHub pull request when you export an article
- Summarize a post with ChatGPT, Perplexity or Claude from the blog, docs and journey pages

### Changed

- Update the services page headline
- Refresh the app's prompts, home, profile, sites and user menu screens
- Send page changes to GitHub as pull requests
- Article pull requests check your repository's layout first and update the existing file in place

## [0.6.0] - 2026-12-10
<!-- release: 0.6.0 commit:2365c14 -->

### Added

- Connect GitHub and publish changes to your site's repository as a pull request, with a choice of what publishing can change
- Emails use the AgenticSEO logo and green buttons, and the sign-in code email is now HTML
- See your site's logo in the site switcher
- Choose All sites in the site switcher
- Add LinkedIn and X icons to the site footer
- Let connected agents write and rewrite articles

### Changed

- The marketing site and the app now have separate addresses, for better search indexing
- The homepage is available as Markdown for AI agents
- The writer fixes titles that quality checks flag as wrong or invented
- One-off emails use the shared AgenticSEO template
- Rename the Start free and Start tracking buttons to Join the waitlist
- Onboarding reads your site's sitemap to find your pages
- Show the article cover at the top of the draft
- Export articles as Markdown in your site's import format
- Ready tickets can be marked published
- Article covers pick up your site's current logo and colour

### Fixed

- Fix the save button
- Fix the redirect after opening a ticket
- Fix the article cover image

## [0.5.1] - 2026-12-07
<!-- release: 0.5.1 commit:d5fa3d1 -->

### Added

- Add Connect with Google alongside the service account key (072cefc)
- Add gamification: badges, levels and progress in the site header (3baba9e)
- Add AFDocs-style agent readiness check to Site health (143d6b3)
- Add interlinking across docs and changelog, and improve agent readability (7f8d14b)
- Add Copy page menu to docs guides and clickable docs topic cards (8697fc1)
- Add Summarize post with AI to blog posts (9844f76) ![Summarize post with AI panel with ChatGPT, Perplexity and Claude buttons beside a blog post](/changelog/summarize-with-ai.png)

### Changed

- Hide the keyword section
- Make the site readable by AI agents (5a8603a)

## [0.5.0] - 2026-12-04
<!-- release: 0.5.0 commit:5094046 -->

### Added

- Connect Claude Code and other MCP agents to your sites: sign in once in the browser, and the agent keeps its own access, with a setup panel and an Agents page in settings ![Consent screen asking to allow an agent to use agenticseo](/changelog/mcp-oauth-consent.png)
- Create personal API tokens for headless agents, with read-only or read-and-write access, and see or disconnect connected apps ![API tokens page with the Create token form, connected apps and token list](/changelog/api-tokens.png)
- Let agents create and update tickets on your sites, from a read-and-write connection or token
- Create a ticket with a new button and link
- Search with a new search bar
- Create a ticket from a page using the up and down keys
- Set up skills separately for each site
- See the path in board view
- See error messages as clear pop-up notifications

### Changed

- Use the four-colour Google logo on the sign-in button
- Menus are renamed, and a new Prompts menu groups prompt tools
- Dates use a new format
- Check a page's Search Console numbers before rewriting a published article
- Approved product facts are refreshed from your website before every brief and article
- Article titles and meta titles are kept to 60 characters, with clearer snippet and intent rules

### Removed

- The name field is gone from the login form

### Fixed

- Sign-up, onboarding, time zones and site limits are fixed after QA feedback

## [0.4.0] - 2026-11-30
<!-- release: 0.4.0 commit:f1ff9a7 -->

### Added

- Chat with us live from the bottom corner of the website
- Cancel an article while the writer is working on it, and see cancelled cards in a hidden Cancelled column on the board
- Upgrade plan buttons appear on the Credits page, which now also lists the actions that are free

### Changed

- Article QA rounds now settle faster: the reviewer remembers the last round and the writer applies the exact fixes, so they stop undoing each other
- Each page gets one open ticket: prompt, indexing and gap tickets reuse the ticket already open for that URL
- The To do column on the board is ordered by priority and score, the same order the writer picks from
- The Credits card on Home opens your credit usage history
- Onboarding now completes the Business profile step, and product facts are a separate optional step
- Publishing copy is consistent everywhere: nothing goes live without you, and you can publish to WordPress or by hand on every plan
- Keyword research shows when it is running or has failed, instead of "never"
- Page titles match their tab labels, and the Articles page header and empty-board button are tidier
- The [docs](/docs) are redesigned and rewritten in plain language, with new header menus and footer links ![Docs home with a search box and topic cards](/changelog/docs-redesign.png)
- Article text is easier to read in dark mode
- The Stripe billing portal button is hidden when there is nothing to manage

### Fixed

- First sign-in no longer trips on a missing AI connection, broken Search Console links or code sign-ins without a password; each shows a clear message
- Writer failures are explained in plain words, and fixes are no longer undone in later rounds

## [0.3.0] - 2026-11-27
<!-- release: 0.3.0 commit:2b7616b -->

### Added

- Read the day-by-day story of how AgenticSEO was built on the new [Journey](/journey) page ![Journey page with the chapter list, starting with Once upon a blank page](/changelog/journey-page.png)
- Follow a step-by-step guide to create the Search Console service account key when you connect Integrations
- Sign in to WordPress with a login and password when you publish, and publishing now copes with unusual replies from your site

### Changed

- Rewrite the [About](/about) page with company details and the eight products built and marketed in-house ![About page telling why AgenticSEO was built](/changelog/about-page.png)
- Footer links scroll to the top when you are already on that page
- Site scan reads your comparison index page, and the AI fill lists every competitor named there
- Check facts against my website now updates your approved product facts, with a safety check against a much shorter list
- Let search engines and AI crawlers fetch article images

### Fixed

- Show a clear message instead of an error when Stripe refuses a Checkout

## [0.2.0] - 2026-11-26
<!-- release: 0.2.0 commit:9184cfe -->

### Added

- Publish to WordPress: send an article as a draft, publish it, or update the live page, with a history of each publish in the site's publishing settings
- Find keywords your competitors rank for and you do not, with a monthly refresh, a table on the Keywords page and one-click tickets
- Compare pages for eight more tools: TrendlyAI, Rank Prompt, LLMrefs, Am I On AI?, Waikay, Rankscale, Xicmo and AmICited ![Best Rankscale Alternatives page with a price comparison against AgenticSEO](/changelog/alternatives-page.png)
- Add competitor and plan steps to onboarding, with a site audit, content review and platform detection
- Add friendly error, not-found and loading screens
- Show an animated Google Search Console chart on the home page ![Google Search Console chart showing 141K clicks and 22.5M impressions rising over time](/changelog/search-console-proof.png)

### Changed

- Refresh the logo, site header and home page
- Retry AI calls automatically when a provider is rate limited, overloaded or the network drops, and stop cleanly when you stop a job
- Describe grouped site health issues in plain sentences and remove the platform card

### Fixed

- Keep a title you lock in the brief however it is worded, including one named in an earlier QA report, so keyword checks no longer fight the lock
- Place screenshots and link anchors in code when a rewrite follows QA notes

## [0.1.1] - 2026-11-25
<!-- release: 0.1.1 commit:3c8a217 -->

### Added

- Add a Featured On strip above the footer (604b168)
- Add blog posts to the site search window (Ctrl+K), matched by title, description, keyword and tags
- Added dnd feature for board (0c405ab)
- Added action badge for user (c8995b1)
- Added autofix feature (77d8f56)
- Add Google Tag Manager to the root layout (19a5432)
- Add Continue with Google sign-up and log in (745d314)
- Add the newsletter issue sender (e01002d)
- Add newsletter unsubscribe with a signed link (d4bbb47)
- Add three free tools: AI crawler checker, llms.txt generator and schema generator (410dd2b)
- Add a public changelog page and link it from the footer (06d2b2f)
- Add the weekly account digest email (774435e)
- Add onboarding emails: welcome plus daily tips for 7 days (5789499)
- Add changelog generated from commits, with a release script (d0a8f67)

### New articles

- Published [Why AI Answers Change Every Time (and How Mention Rate Fixes It)](/blog/why-ai-answers-change-mention-rate)
- Published [What Is Generative Engine Optimization? 2026 Guide](/blog/what-is-generative-engine-optimization)
- Published [A Weekly SEO Content Workflow for Solo Founders](/blog/weekly-seo-content-workflow-solo-founder)
- Published [How to Track AI Referral Traffic in GA4 (Step by Step)](/blog/track-ai-referral-traffic-ga4)
- Published [7 Search Console Reports Every SaaS Founder Should Check Weekly](/blog/search-console-reports-to-check-weekly)
- Published [How to Get Cited in ChatGPT: A Step-by-Step Guide](/blog/how-to-get-cited-in-chatgpt)
- Published [How SaaS Companies Get Recommended by AI (What the Data Shows)](/blog/how-saas-companies-get-recommended-by-ai)
- Published [SaaS Comparison Page Templates: 10 That Win X vs Y Prompts](/blog/comparison-page-templates-for-saas)
- Published [Best Affordable AI Visibility Tracking Tools for Startups (2026)](/blog/cheap-ai-visibility-trackers-for-solopreneurs)
- Published [7 Best GEO Tools That Write Content and Measure AI Visibility](/blog/best-geo-tools-that-write-content)
- Published [Best AI Visibility Tools 2026 for Small Teams and Solo Founders](/blog/best-ai-visibility-tools)
- Published [8 Best AI SEO Writing Tools With Fact-Checking and QA (2026)](/blog/best-ai-seo-writing-tools-with-fact-checking)
- Published [8 AI Search Ranking Factors That Matter (and 4 That Do Not)](/blog/ai-search-ranking-factors)
- Published [21-Point AI Content QA Checklist (Before You Hit Publish)](/blog/ai-content-qa-checklist)

### Changed

- Decide image needs from the live page; add a library product image automatically (ce82589)
- Move localhost page addresses onto the live site address (7c6ebfe)
- Refresh of a product page needs no cover or product screenshot; writer is not given person-only fixes (cba9731)
- Floor Images/CTA/schema at 4/5 when code checks pass; ignore blog cover and unavailable screenshots (985b49d)
- Show credits, not tokens, on customer pages for every account (329e6ee)
- Rewrite fixes QA items itself; patch-based rewrite, preflight, optional covers, board drag-and-drop (1a2ef5c)
- Improve SiteSearch component with enhanced icon support, source filtering, and keyboard navigation (a4747a9)
- Enhance dark mode support across marketing components by updating styles and classes for better visibility and consistency (f842741)
- Record a risk note when an edit changes the title of an existing URL; make the pros/cons template match approved product facts (f4b88d9)
- Keep the chosen cover on rewrites and count covers in the Images check (496b228)
- Rebuild the sitemap hourly so post dates are never stale (5478202)
- Rewrite the article starts from the current draft and its QA fixes (e2ddf3f)
- When the brief limits external links to a list, check them and turn others into plain text (4c36b40)
- Show the start and end of each over-long paragraph and where to split it (3cb580d)
- Auto-remove writer notes and split long paragraphs; writer follows the brief's top-of-page order (ccee631)
- On kept-title refreshes, put the primary keyword in the meta title and description, as QA requires (036d7bd)
- Count the library cover chosen with Change cover as an article image (9155918)
- QA guide: link screenshot fixes to Data services, where the screenshot settings are (6135512)
- Homepage and privacy: stop implying citations and auto-publishing, drop AI provider keys (ae14b5f)
- Rewrite brief and draft when approved facts change; add facts-win QA rule; sync lockfile (1f8c542)
- Align Terms, docs and articles with Free/Starter/Pro credit plans; render pricing FAQ answers in HTML (157087f)
- Optimised article/content page (a86e7a5)
- Next.js 16.4.6 security upgrade, plus credits billing and a simpler app for non-developers (#6) (c5ad4d8)
- Qa autofix and jest (#5) (c4c5755)
- Qa autofix and jest (#4) (1b27105)
- Fix/metadata base url (#3) (99aacf5)
- Set metadataBase from SITE_URL (#2) (bee59cc)
- Qa autofix and jest (#1) (939a208)
- Escape raw HTML in articles and JSON-LD in script tags (9ce3d60)
- Refuse IPv4-mapped IPv6 addresses in the crawler checker (498c50b)
- Show in-progress states in blue instead of purple (262a207)
- Move marketing colours to the brand green and fix dark calendar cells (525b570)
- Load the reCAPTCHA script when a form needs a token (2cad01f)
- Describe the newsletter as it works today (6e65541)
- Rebuild the FAQ schema when a draft's FAQ is saved (2928aba)
- Confirm newsletter sign-ups by email (double opt-in) (953e0be)
- Turn off website publish; add article download, copy and a two-column draft editor (e090784)
- Restyle the app in a Buffer-style theme (5fc7fcb)
- Write the footer copyright as AgenticSEO, a product of Andolasoft Inc (f91dd99)
- Stop the article cover from overlapping the text below it (33d1032)
- Link the free tools from the header and as their own footer column (fa0661a)

### Fixed

- Fix long titles and heading spacing in code; icon polish; rewrite format rules (3c8a217)
- Fixed writer changes (b876d66)
- Fix approved-facts conflicts from the Needs your decision dialog (5ce7110)
- Fix small gaps in publishing, favicon, onboarding and Copy HTML (13dea17)

## [0.1.0] - 2026-10-30
<!-- release: 0.1.0 commit:2db7476 -->

### Added

- Add OrangeScrum and Oconstruction to the Ecosystem column, with icons (9ce9415)
- Add an Ecosystem column to the footer with our products (5febbde)
- Add a Company column to the footer and an About page (8858a4d)
- Add TL;DR blocks and varied calls to action to the blog articles (acf56d2)
- Add sideways-scrolling rows for listicles and comparisons on the blog (567f2a9)
- Add site search (Ctrl+K) to the public pages (9d51742)
- Add help links in the app, a tour restart, and a clearer billing error (ef651de)
- Add 30-day content calendar (4756f1a)
- Add Search Console indexing check: technical and content problems (75acaa7)
- Add a waitlist, and feedback and feature requests in support (48775fd)
- Add suggested QA fixes with one-click insert into the draft editor (c76fad6)
- Add passwordless sign-in, support tickets, newsletter and multi-provider email (21852ff)
- Add free buyer-question finder and AI visibility test kit (b3e7292)
- Add free page checker at /tools/page-checker (a454c6b)
- Add three beginner blog posts on AI visibility (ac2a356)
- Add draft editor and QA guidance (f58b95a)
- Add blog covers, CTA images, cover picker and ticket header dialogs (e5787a5)
- Add account AI settings, batch processing, cost cuts and home page redesign (b2672ef)
- Add marketing site, help docs, onboarding and repeated prompt runs (0f1758f)
- Add X distribution, daily Search Console performance, favicon and reCAPTCHA (bdc0e68)

### Changed

- Rename Oconstruction to Oconstruction in the footer (377384a)
- Write Orangescrum as one word in the footer (d098149)
- Move the legal links out of the footer columns into one bottom row (321f47b)
- Lay out the public footer like the template (feecfc1)
- Set the legal entity and mailing address to Andolasoft Inc (73c5d28)
- Use support@agenticseo.com wherever the product asks for an email (4eac316)
- Simplify the AI answers page for beginners (c2b5193)
- Make the app easier for people new to SEO (db8f985)
- Split blog covers into three designs (A, B, C) for an engagement test (7177a1a)
- Give each settings tab its own page (60e9850)
- Use the soft answer cover on blog list cards and the lead story (eb3a657)
- Soften the article cover to pastel tints, in the style of the Supademo blog (7ace0e2)
- Show the question and answer on article cover images (prototype) (b20ad30)
- Continue the template port: section headings, integrations strip, pricing (77072a0)
- Restyle the home hero and sign-in pages after the template (54bdeca)
- Tidy the sidebar: grouped menus, and a Help section above the footer (dc1edfa)
- Show the Recommended badge inside the pricing card (a461809)
- Show each site's icon and a color band on the sites list (929b9e2)
- Move notification choices from each site to the account (70e66a8)
- Auto-publish off by default, owner notifications, and a 30-minute alert summary (1ab9fab)
- Give every sidebar line its own icon (b4009ab)
- Turn ChatGPT and Gemini checks on for the Free plan (d3b34cb)
- Enforce plan limits and add a Plan and usage page with an upgrade path (7e4b7d3)
- Rewrite the help center for the current app, with a "Using the app" section (3248ae9)
- Run the indexing check in the background, with spinners and a busy lock (d739f72)
- Fill business details with AI during onboarding, and add a first-visit tour (68f7973)
- Explain the count mismatch, check the most important pages in batches (a2bfb23)
- Separate "URL is unknown to Google" into its own section with plain steps (3868a56)
- Describe AI as included in the plan across marketing, docs, blog and legal (6c8f6f9)
- Make the per-site price, limits and article cap clear on the pricing page (8c4e9f2)
- Switch AgenticSEO to a free plan and one per-site plan (174905f)
- Update site pages, agents, layout and account profile (28024f0)
- Multi-tenant agentic SEO pipeline app (3dc8720)

### Removed

- Remove the support email from the footer (71aeaf5)
- Remove the company address from the footer copyright line (36c32d7)
- Revert sign-up waitlist gate: restore open passwordless sign-up (d832c7b)

### Fixed

- Fix inventory sync failing on duplicate page paths (32a93ab)
- Fix Delete site: in-app confirmation and reliable navigation (2c0ca86)
- Fix Anthropic 400 on prompt cache TTL order (53023c4)
