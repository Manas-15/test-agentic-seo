# Plan: make AgenticSEO simple for people who are not developers

Status: proposal, nothing built yet. Written 2026-11-20.

## 1. The problem

A new, non-technical user opens a site and sees **20 things at once**: 12 site menu items in 5 groups, 5 help links and a tour button. On top of that, the pages use words they do not know: "tickets", "briefs", "QA gate", "indexing", "conversions", "SERP", "Search Console", "mention rate".

Result: the person cannot tell what to do first, and may leave before the first article is written.

**Goal:** a person who has never done SEO opens the site and knows in 10 seconds (1) what this app does for them, (2) what to do next, (3) where to look for results.

## 2. Proposed sidebar: 6 menus

Today the sidebar has 12 site items plus a Help group. The new sidebar has exactly 6, with plain names.

| # | New menu | What the person sees | Replaces (today) |
|---|---|---|---|
| 1 | **Home** | One "next step" button, setup checklist, this week at a glance, latest news | Overview |
| 2 | **Articles** | Tabs: **To do and in progress** (board), **Calendar**, **Images** | Article plan, Publishing calendar, Images |
| 3 | **Results** | Tabs: **On Google**, **In AI answers**, **Article results**, **Google indexing** | Google results, AI answers, Results of your articles, Google indexing |
| 4 | **Activity** | Tabs: **What the app did**, **Cost** | Activity log, AI usage |
| 5 | **Help** | One page: Help center, Contact support, Send feedback, Request a feature, Show the tour | The 5 Help links and the tour button |
| 6 | **Settings** | Tabs reduced to 4 (see section 4). "What the app learned" moves here as **Teach the app** | Settings, What the app learned |

Also:
- **"All sites" stops being a menu.** It becomes a **site switcher** at the top of the sidebar (site name with a small dropdown, plus "Add a site"). This keeps the 6-menu limit.
- **Account** (plan, notifications, log out) stays in the user box at the bottom, not in the menu.
- **Badges:** keep only two: open articles on *Articles* and a red dot on *Activity* when something failed. Drop the counts on Images, lessons and AI answers.
- **Order** follows the real flow: Home, then Articles, then Results, then the rest.

Why this grouping: the app does three things, so the menu has three main items: *plan and write articles*, *see what happened*, *set it up*.

Alternative if you prefer: fold **Activity** into Home (a "Recent activity" list) and move **Cost** under Settings, which frees a slot for a dedicated **Teach the app** menu.

## 3. To-do list

Do the phases in order. Each phase can ship by itself.

### Phase 1: Sidebar (about 1 to 2 days)
- [ ] Rewrite `siteNav()` in `src/components/app-nav.ts` to return the 6 items above. Update `SiteNavCounts` to the two remaining badges.
- [ ] Update `src/components/app-shell.tsx`: remove the Help list (lines ~91-94) and the tour button from the sidebar, add the single **Help** item, add the site switcher at the top.
- [ ] Update the badge numbers computed in `src/app/sites/[siteId]/layout.tsx` (it passes `running`, `openArticles`, `images`, `lessons`, `prompts` today).
- [ ] Keep every existing URL working (`/board`, `/calendar`, `/insights`, and so on). Tabs link to them, so no old bookmark or email link breaks.
- [ ] Add a shared tab bar component (the Settings tab bar in `settings/settings-tabs.tsx` is the model) and use it on the Articles, Results and Activity pages so each group highlights its menu item while a tab is open.
- [ ] Add a **Help** page at `/sites/[siteId]/help` with the 4 links and the "Show the tour" button.

**Done when:** the sidebar shows exactly 6 items on every site page, on phone width too, and every old URL still opens.

### Phase 2: Plain words (about 1 day)
Rename what the person reads. Keep the old term in small text where it helps, for example "Article plan (tickets)".

| Today | Say instead |
|---|---|
| Ticket / Ticket board | Article / Article plan |
| Brief | Article outline |
| QA gate / QA report | Quality check |
| Needs human | Needs your decision |
| Indexing | Is Google showing my pages? |
| Conversions / CTAs | Sign-ups and sales / Buttons that send readers to you |
| Search Console / SERP | Google Search Console (add "free Google tool, shows how people find you") / Search results |
| Mention rate | How often AI names you |
| Lessons | Things you taught the app |
| Run keyword research | Find new article ideas |
| Run audit | Check my existing pages |
| Sync conversions | Update sign-up numbers |

- [ ] Put these in one file (for example `src/lib/labels.ts`) so wording is changed in one place.
- [ ] Add a short one-line explanation under each page title ("This page shows which articles are planned, being written, or ready").
- [ ] Reuse `src/lib/glossary.ts` for small "?" tooltips next to unfamiliar words in the app.
- [ ] Update the guided tour text in `src/components/app-tour.tsx` to the new menu names (it highlights sidebar links by `href`, so keep the hrefs or update the tour list).
- [ ] Update `content/docs/app/*` so the help articles use the same names.

**Done when:** a person who has never seen the app can read every menu and page title without a dictionary.

### Phase 3: Home page that tells you what to do (about 1 to 2 days)
- [ ] Show **one** big next-step card at the top (the Overview already has "Your next step", keep it and make it the largest element).
- [ ] Cut the 5 stat cards to 3 the person understands: *Articles waiting*, *Published this week*, *Needs your decision*. Move "AI tokens in/out" to Activity > Cost.
- [ ] Turn the **Setup** list into 3 required steps (Business profile, Connect Google, Add a button/link for readers) and fold the 4 optional lines into one "Optional extras" collapsed row.
- [ ] When setup is incomplete, show a progress bar ("2 of 3 steps done") instead of the word "Incomplete".
- [ ] Empty states everywhere: when a page has no data, say what will appear and what creates it, with one button (for example Results > In AI answers: "No results yet. They appear after the first weekly check. Run it now").

**Done when:** a brand-new site's Home shows a single obvious action, and no page is ever a blank table.

### Phase 4: Fewer, safer Settings (about 2 days)
Today Settings has 10 tabs: general, business, integrations, services, analytics, conversions, schedule, QA, AI prompts, emails.

- [ ] Regroup into 4 tabs:
  1. **My business**: general + business profile + buttons/conversion pages + *Teach the app* (lessons).
  2. **Connections**: Google Search Console, analytics, keyword and search sources, screenshots. Show only Search Console up front; the rest sit under a collapsed **Advanced connections**.
  3. **Schedule and quality**: schedule + quality rules + AI answer checks. Collapsed **Advanced** for reading grade, max rewrites, score threshold. Ship good defaults so nobody has to touch them.
  4. **Emails**: notifications and email reports.
- [ ] Keep old `/settings/<slug>` URLs as redirects to the new tab.
- [ ] Add "Test connection" success/failure messages in plain language ("Connected. We can see 28 days of Google data").

**Done when:** a new user can finish setup touching only tabs 1 and 2, and only 3 fields.

### Phase 5: Guided first run (about 2 days)
- [ ] After sign-up, run a short wizard: *your website* then *what you sell* then *connect Google* then "We found 8 article ideas". The onboarding page already scans the site without needing an AI key, so reuse that.
- [ ] Replace the 9-stop tour with a 3-stop tour: Home, Articles, Results. Offer the rest from Help.
- [ ] Add a "What happens next" strip on Home: *Monday: new ideas, Weekdays: one article, Thursday: page check*, written from the person's own schedule.
- [ ] Say clearly what the app does **not** do. Publishing to a CMS was removed, so the end of the flow is **Download or copy the article**. Label it that way, so nobody waits for an auto-publish that will not come.

### Phase 6: Clean up docs and old wording (about 1 day)
- [ ] The README and `content/docs/pipeline/publishing.md` describe WordPress, Ghost, Webflow, Shopify, GitHub, webhook publishing and X posting. That code is gone. Rewrite them to match the product.
- [ ] Remove `npm run test:x` and `test:e2e` from the README if the scripts no longer exist.
- [ ] Add a one-page "How AgenticSEO works" to Help with the 4-step picture: *Ideas, Write, Check, Download*.

## 4. What stays and what is hidden (summary)

| Keep visible | Move behind "Advanced" or into a tab | Admin only |
|---|---|---|
| Home next step, Articles, Results, Help | Keyword sources, SERP provider, screenshots, analytics providers, reading grade, rewrite limits, schedule hours | AI model and keys, budgets, prompt library, payments |

## 5. How we will know it worked

Test with 3 people who have never used the app (a shop owner, a marketer, a student). Give each one task and no help:

1. "Add your website and get the first article idea." (target: under 5 minutes)
2. "Find out if your last article is on Google." (target: under 1 minute)
3. "Change when the app writes." (target: under 1 minute)

Success: all three finish tasks 1 to 3 without asking a question, and nobody says "I don't know what this word means" about a menu or page title.

## 6. Risks and notes

- **The tour and emails link to old URLs.** Keep the URLs; only change what is shown. Check `src/lib/content-email/*` and `src/lib/digest/*` for hard-coded links before moving pages.
- **Wording changes touch AI prompts too** if labels are reused there. Change UI labels only; do not edit `src/lib/agents/prompts.ts` as part of this plan.
- **Tests:** none of the Jest tests reference the sidebar, so add one small test that `siteNav()` returns exactly 6 items.
- **Do the phases separately** so each can be reviewed and rolled back on its own. Phase 1 alone already removes most of the confusion.

## 7. Suggested order and effort

| Phase | Effort | Gives the user |
|---|---|---|
| 1. Sidebar | 1-2 days | 6 menus instead of 20 things |
| 2. Plain words | 1 day | Understandable labels |
| 3. Home | 1-2 days | A clear first action |
| 4. Settings | 2 days | Setup without jargon |
| 5. First run | 2 days | Guided start |
| 6. Docs | 1 day | Honest, current help |

Total: about 8 to 10 working days for one developer.
