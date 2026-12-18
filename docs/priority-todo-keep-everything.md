# Priority to-do: simplify AgenticSEO without dropping any feature

Companion to [simplify-for-non-developers-plan.md](simplify-for-non-developers-plan.md). Written 2026-11-20.

**Rule:** nothing is deleted. Every feature gets a home in the new 6-menu layout. Simplifying means *moving, renaming and hiding*, not removing.

## 1. Where every current feature lives after the change

| Today | New home | Visible by default? |
|---|---|---|
| Overview | **Home** (next step, 3 stats, activity panel) | Yes |
| Article plan (board, ticket page, draft editor, QA report, review links and notes) | **Articles > Plan** | Yes |
| Publishing calendar | **Articles > Calendar** | Yes |
| Images (product screenshot library) | **Articles > Images** | Yes |
| What the app learned (lessons) | **Settings > My business > Teach the app** | Yes |
| Google results (daily Search Console numbers) | **Results > On Google** | Yes |
| AI answers (prompts, competitors, gap tickets) | **Results > In AI answers** | Yes |
| Results of your articles | **Results > Article results** | Yes |
| Google indexing | **Results > Google indexing** | Yes |
| Activity log (jobs, Run now, Stop) | **Activity > What the app did** (last 5 also on Home) | Yes |
| AI usage | **Activity > Cost** | Yes |
| Help center, Contact support, Feedback, Feature request, Tour | **Help** (one page) | Yes |
| Business profile, approved facts, CTAs, conversion pages | **Settings > My business** | Yes |
| Google Search Console key | **Settings > Connections** | Yes |
| Analytics (GA4, PostHog), keyword sources, SERP provider, screenshots | **Settings > Connections > Advanced** | Hidden until opened |
| Schedule, QA rules (reading grade, min score, max rewrites), AI answer runs | **Settings > Schedule and quality > Advanced** | Hidden until opened |
| Email notifications and reports | **Account > Notifications** | Yes |
| All sites | **Site switcher** (top of sidebar) | Yes |
| Plan, billing, notifications, log out | **User box** (bottom of sidebar) | Yes |
| Admin panel, public blog, docs, tools, pricing | Unchanged | n/a |

## 2. Priorities

**P0 = cannot skip.** If these are missing, the product is confusing or loses its value.
**P1 = should do.** Big gain, but the product still works without it.
**P2 = nice to have.** Do after launch feedback.

### P0: cannot skip

| # | Task | Why it cannot be skipped | Effort |
|---|---|---|---|
| 1 | Rewrite `siteNav()` in `src/components/app-nav.ts` to 6 menus and add the site switcher in `app-shell.tsx` | This is the confusion you reported | 1-2 d |
| 2 | Tab bars for Articles, Results and Activity, so the 12 old pages stay reachable | Keeps every feature | 1 d |
| 3 | Keep **all old URLs** working (`/board`, `/insights`, `/settings/<tab>`, ...) | Emails, bookmarks and the tour link to them | 0.5 d |
| 4 | Plain-word labels in one file (ticket to article, QA gate to quality check, conversions to sign-ups, ...) | Menu names are useless if the words are still jargon | 1 d |
| 5 | Home: one big next-step card, 3 stats, progress bar for setup | The first screen decides if a user stays | 1-2 d |
| 6 | Empty states on every page (what will appear, what makes it appear, one button) | New sites are empty everywhere today | 1 d |
| 7 | **Failure visibility:** red dot on Activity and a plain message on Home when a job fails, a budget runs out or billing locks the site | Silent failure is the worst experience for non-developers. This logic exists (`alerts.ts`) but is admin-facing | 1 d |
| 8 | Say clearly what happens after QA passes: **Download or copy the article** (publishing to a CMS was removed) | Users will otherwise wait for a publish that never comes | 0.5 d |
| 9 | Fix README and `content/docs/pipeline/publishing.md` (they still describe WordPress, Ghost, X, and so on) | Wrong docs destroy trust | 0.5 d |

### P1: should do

| # | Task | Effort |
|---|---|---|
| 10 | Settings: 10 tabs to 4, advanced options collapsed, with good defaults | 2 d |
| 11 | Plain-language "Test connection" results ("Connected. We can see 28 days of Google data") | 0.5 d |
| 12 | One-line description under every page title, "?" tooltips from `glossary.ts` | 1 d |
| 13 | Home activity panel (last 5 jobs, what is queued) | 1 d |
| 14 | Update the tour (`app-tour.tsx`) and help docs to the new names | 1 d |
| 15 | Help page with a "How AgenticSEO works" picture: Ideas, Write, Check, Download | 0.5 d |
| 16 | A test that `siteNav()` returns exactly 6 items | 0.25 d |

### P2: after launch feedback

| # | Task |
|---|---|
| 17 | First-run wizard: website, what you sell, connect Google, "we found N ideas" |
| 18 | 3-stop tour (Home, Articles, Results) |
| 19 | Letter grade (A to F) for the site audit and the indexing check |
| 20 | Outcome headline on Home (estimated search opportunity, progress over time) |
| 21 | Bring back **one** simple publish option (WordPress or webhook) |
| 22 | Free-tier "first value" experience: a sample audit and 2 sample articles before the user adds any key |

## 3. What you must NOT touch (it is the product's value)

These features are the reason AgenticSEO is better than a generic AI writer. Do not hide them, merge them away or simplify their logic. Only restyle and rename.

1. **Approved product facts + QA check for unsupported claims.** No facts means articles can state wrong prices or features.
2. **QA gate with rewrite loop** (code checks + AI editor, score out of 40, then "Needs your decision").
3. **AI answers tracking** with repeated runs, competitor share and gap tickets. This is the differentiator.
4. **Draft editor, QA report and review links** (clients can comment without an account).
5. **Per-site AI budgets, plan limits, Stripe billing lock, and the Stop button.** They protect your money.
6. **Image library.** The QA check requires real product images, so removing it breaks QA.
7. **Lessons.** They are injected into every agent prompt. Only the *name* changes.
8. **Security basics:** encrypted keys, session checks in `requireSite`, signed links.

## 4. What can be skipped or delayed safely

- Dark-mode polish, new animations, new marketing pages.
- Splitting or renaming the admin panel. Non-developer users never see it.
- A new design system or a rewrite of the components.
- Renaming database tables or job types (users never see them; renaming risks data loss).
- A redesign of public blog, docs and `/tools` pages.

## 5. Suggested order

1. **Week 1:** P0 items 1 to 6 (sidebar, tabs, URLs, words, Home, empty states). Ship it.
2. **Week 2:** P0 items 7 to 9, then P1 items 10 to 16.
3. **Later:** P2, decided by what real users get stuck on.

Total P0 is about 8 days, P1 about 6 more. A single developer can ship P0 in two weeks.

## 6. Done means

- The sidebar shows exactly 6 items on every site page and on a phone.
- Every row in section 1 can be reached in at most 2 clicks.
- All old URLs still open. `npm test` passes, including the new nav test.
- Three first-time users finish "add a site and get the first article idea" in under 5 minutes with no help.
