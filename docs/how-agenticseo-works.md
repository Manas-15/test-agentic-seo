# How AgenticSEO Works (Internal Workflow)

**For:** the AgenticSEO team (support, product, new developers).
**Purpose:** explain, in plain words, what happens from the moment a user adds their website until an article is ready to go live.

---

## 1. The product in one minute

AgenticSEO is like a small content team that works for you every week:

1. It **looks at your website and Google data**.
2. It **finds topics worth writing about** and makes a to-do ticket for each one.
3. It **writes the article** from a plan (called a *brief*).
4. A strict **QA gate checks the article**. If it fails, the writer fixes it and QA checks again.
5. When it passes, the article waits in **Ready**. A person approves and puts it live.
6. Later it **checks how the pages perform** and makes new tickets to improve them.

Everything the AI does costs **credits**. The user is the boss: nothing is published without a person.

---

## 2. Step by step: a user puts their site in

### Step A: Sign up
- The user creates an account (name, email, password, reCAPTCHA).
- They get **50 free credits**. Free credits must be used **within 7 days**.
- The system starts the **onboarding emails** and tells the admins about the new signup.
- The user is sent to the **Onboarding** screen.

### Step B: Onboarding (3 short steps)

| Screen | What happens behind the scenes |
|---|---|
| **1. Your website** | The user types their web address. The app opens the home page and up to 4 key pages (About, Pricing, Features, Products...). It reads the title, description, language and text. Nothing is published or changed on their site. |
| **2. Your business** | The AI reads what was found and **fills in the business details for the user**: what the business does, who buys it, products, facts (pricing, features), competitors, topics, voice, banned phrases. The user checks and fixes it. Only "What the business does" is required. |
| **3. Create** | The site is saved. The user lands on the site Overview. |

The AI key is **not** asked from the user. The platform admin sets one AI key for everyone.

### Step C: What the system saves when the site is created
- Site name, URL, and the business profile.
- A **guess** for Google Search Console: `sc-domain:yourdomain.com`.
- **Default settings** (the user can change all of them later):

| Setting | Default |
|---|---|
| Research day | Monday, 06:00 UTC |
| Audit day | Thursday, 06:00 UTC |
| Tickets per research | 5 |
| Articles written automatically | up to 3 per week (max 1 per day) |
| Reading grade | 7 or lower |
| Minimum words | 900 |
| Minimum images | 1 |
| QA pass score | 32 out of 40 |
| Rewrites allowed | 2 (so 3 tries in total) |
| AI answer checks (ChatGPT, Gemini) | on, 5 prompts, 3 runs each |

- The user can add only as many sites as their plan allows.

### Step D: The user finishes setup (Overview page)
The Overview shows a setup checklist. The most important items:

1. **Business profile**, especially the **approved product facts**. QA fails any business claim that is not in these facts, so they must be right.
2. **Calls to action (CTAs)**: the buttons or links every article must send readers to.
3. **Google Search Console**: connect with a service account key. This gives real data (queries, clicks, rankings).
4. Optional: extra keyword sources, search results for outlines (SERP), screenshots, analytics (GA4 or PostHog), image library.

The product still works without Search Console, but the AI has less data and notes this as a "data gap".

---

## 2b. The big picture: 3 phases (read this first if you are new)

After a user adds a site, everything the product does fits into **three phases**. Think of a new employee: first they **learn the business**, then they **collect information**, then they **do the work and improve it**. The phases repeat every week.

```
  1. SITE BRIEFING        2. CONTENT COLLECTING        3. OPTIMIZING
  "Who are you?"     ->   "What do you have and   ->   "What should we write
                           how is it doing?"             or fix, and is it good?"
        ^                                                        |
        +------------------ lessons and new data <---------------+
```

### Phase 1: Site briefing (learn the business)
**Goal:** the AI must understand the business before it writes a single word. A wrong understanding means wrong articles.

| What happens | Detail |
|---|---|
| Read the public pages | Home page plus up to 4 key pages (About, Pricing, Features...). Nothing on the site is changed. |
| AI drafts the business profile | What the business does, customers, products, **approved product facts**, competitors, voice, banned phrases, topics to write about and avoid. |
| The user checks it | The user fixes anything wrong. This is the most important human step. |
| Calls to action (CTAs) | The links every article must lead readers to (sign up, book a demo...). |
| Saved as the "business brief" | Every later AI job (research, writer, QA) starts by reading this brief. |

**Why it matters:** QA fails any claim that is not in the approved facts. Good facts here = fewer failed articles later.

**Where it keeps improving:** the **Lessons** page. Every lesson (from the user or from QA mistakes) is added to the business brief.

### Phase 2: Content collecting (gather the facts)
**Goal:** collect real data, so decisions come from evidence and not guesses.

| What is collected | Where it comes from | Used for |
|---|---|---|
| **All the site's pages** (the "page inventory") | The website sitemap | Knowing what already exists, to avoid writing the same topic twice and to link pages together |
| **How each page performs** (clicks, impressions, position) | Google Search Console (pulled every day, last 28 days for research) | Finding pages that drop, rank on page 2, or have a low click rate |
| **Which pages bring sign-ups or sales** | Google Analytics 4 or PostHog | Putting money-making topics first |
| **Keyword ideas** | Search Console, Google Autocomplete, Bing, DataForSEO | Seeing what people really search for |
| **What the top Google results look like** | Search result providers (SERP) | Planning a better article than what already ranks |
| **How AI assistants talk about the brand** | ChatGPT and Gemini, asked the buyer questions several times | Seeing if the site is named, and which competitors are |
| **The live product pages** | The user's own website, read again at QA time | Catching outdated prices or features in a draft |

Some of this is optional. With only the website and no Search Console, the system still works but notes a **data gap**.

### Phase 3: Optimizing (decide, write, check, improve)
**Goal:** turn the data into better content, and keep checking that it works.

| Step | What happens |
|---|---|
| **Decide** | Weekly research scores opportunities out of 40 and makes **tickets** with a **brief** (the plan for the article). The weekly audit makes tickets to fix existing pages (refresh, low click rate, internal links). |
| **Write** | The writer picks the best ticket and writes the article from the brief. |
| **Check** | The QA gate runs exact code checks and an AI editor review (score out of 40). |
| **Fix** | If QA fails, the writer rewrites from the current draft using the QA notes. After the limit, a human steps in. |
| **Publish** | The passed article waits in **Ready**. A person puts it live. |
| **Measure** | Daily Search Console data shows if the page is growing. This feeds the next research and audit, so the loop starts again. |

### Quick example (follow one site through the phases)
1. **Briefing:** Anna adds her accounting-software site. The AI reads her pricing page and writes "Plans start at $29 per month" into the approved facts. She confirms it.
2. **Collecting:** The system reads her sitemap (80 pages), pulls Search Console data, and sees the page "invoice template" sits at position 14.
3. **Optimizing:** Research creates a ticket "Free invoice template guide" with a brief. The writer drafts it. QA fails it once because a sentence claims a "free plan" that is not in the facts. The writer removes it, QA passes, and the article lands in **Ready**. Anna reviews it and publishes. Weeks later the audit sees the page moved to position 6 and the team learns what worked.

---

## 3. What runs after setup

A **background worker** runs inside the server. Every minute it checks what is due and runs jobs (2 at a time by default). If the server restarts, half-finished jobs are marked failed and tickets go back to their last safe state.

> **Important for support:** the first research does not always start at once. The scheduler waits for the research day (Monday). To start sooner, the user clicks **Run research** on the Overview.

### 3.1 Daily: Search Console pull
- Once a day it pulls clicks, impressions, CTR and position for the whole site and each page.
- The first pull reads the last 90 days.
- This powers the **Search performance** page (what is going up or down).

### 3.2 Weekly: Keyword research (Monday)
1. Reads the website **sitemap** and Search Console page numbers into the **page inventory**.
2. Reads **conversion data** (GA4 or PostHog) to see which pages lead to sign-ups or sales.
3. Collects keyword ideas from the sources that are on: Search Console, Google Autocomplete (free), Bing, DataForSEO.
4. Asks the AI to score every opportunity out of 40 (business fit, evidence, demand, rankability, conversion path, urgency, effort, risk).
5. Drops anything already covered by an open ticket or a recent one.
6. For the best ones (default 5), it **writes a brief**: the plan for the article (angle, outline, keywords, sources, SERP notes).
7. Each one becomes a **ticket** in status `todo`, and a research report is saved.

It is **skipped** if Search Console has no new data since the last run, to save credits-worth of AI usage.

Ticket types: `new_content`, `refresh`, `landing_page`, `comparison`, `internal_links`, `snippet`.

### 3.3 Weekly: Audit (Thursday)
- Compares the last 28 days with the 28 days before.
- Finds pages that **dropped**, pages stuck on **page 2**, **low CTR** pages, and **new queries**.
- Creates **improvement tickets** (refresh, snippet, internal links). Technical problems become tickets that need a human.

### 3.4 Weekly: AI answer checks (after research)
- Lists the questions buyers ask ChatGPT and Gemini.
- Asks each assistant several times and measures **how often the site is named or cited**, and which competitors are named.
- Creates tickets for gaps. Each prompt check costs **1 credit**.

### 3.5 The writer picks up a ticket
The scheduler picks the **best `todo` ticket** (by priority, then score) and starts the article job, if:
- auto pickup is on,
- no article job is already running for this site,
- this week's limit (default 3) is not used up,
- no article was auto-started in the last 24 hours,
- the account has **at least 10 credits**.

Users can also start any ticket by hand.

---

## 4. The article pipeline (writer, QA, rewrite)

```
todo  ->  writing  ->  qa  --pass-->  ready  ->  published
                        |
                      fail
                        v
                     rewrite -> qa  (up to 2 rewrites)
                        |
                   still failing
                        v
                   needs_human
```

### 4.1 Writer
- Costs **10 credits** for a new article (brief, draft, QA and rewrites are all included). **Revising an existing draft is free.**
- If the job fails before any draft is saved, the credits are **refunded**.
- It writes from the brief plus everything it knows about the business (profile, facts, voice, lessons).
- It takes screenshots of real pages when needed, uses images from the user's image library, and builds the schema (structured data), FAQ, meta title and meta description.

### 4.2 QA gate (two parts)
**Part 1: code checks** (fast and exact), for example: reading grade, no em dashes, banned phrases, word count, keyword in title and early in the text, TL;DR, images and alt text, call to action present, no placeholder links, **all internal links really load**, product numbers match approved facts, no overlap with an existing page.
Some simple problems (dashes, extra H1, www host) are **fixed automatically** first.

**Part 2: AI editor review**, which scores 8 areas out of 5 each (40 total): intent, structure, voice, SEO, accuracy, sources, assets, readiness. It also compares the draft with the **live pages of the user's site** to catch outdated facts.

**The article passes only if all of these are true:**
- no critical fails,
- total score is **32/40 or more**,
- no single area is below **3/5**.

### 4.3 If QA fails
- The writer gets the list of required fixes and rewrites **starting from the current draft** (not from zero).
- This repeats up to the limit (default: 1 write + 2 rewrites). The last rewrite removes unsupported claims instead of rewording them.
- The editor's critical points are saved as **lessons**, so future articles avoid the same mistakes.
- If the **same facts conflict** shows up twice in a row, it stops early: the approved facts and the live website disagree, and rewriting cannot fix that.
- After the limit, the ticket moves to **Needs human** with a clear message.

### 4.4 Ready and publish
- A passed article waits in **Ready**. It is **never published automatically**.
- The user can read it, edit it, share a **review link** so others can leave notes, then **revise with notes** (free) or download it.
- The user puts the article on their own site, then marks the ticket **Published** with the live URL (or drags the card to Published on the board).

> **Note:** the app does not push to WordPress, Webflow and similar tools. Some older text in the README still says it does. Posting to X was also removed.

---

## 5. After publishing: the loop continues

- Daily Search Console data shows whether the page is growing.
- The weekly audit makes new refresh tickets for pages that slip.
- The **Lessons** page lets the user teach the system (business, writer, QA, research). Active lessons go into every AI prompt.
- Admins get alerts when jobs fail, budgets are hit, or the worker has trouble.
- Users can get email digests and "ready to publish" alerts.

---

## 6. Credits and plans (quick view)

| Plan | Credits | Notes |
|---|---|---|
| Free | 50, one time | Must be used in 7 days |
| Starter ($49) | 150 per month | Unused credits do not roll over |
| Pro ($69) | 300 per month | Unused credits do not roll over |

| Action | Cost |
|---|---|
| New article (brief, write, QA, rewrites) | 10 credits |
| One AI answer check | 1 credit |
| AI review of one existing article | 1 credit |
| Revising a draft | Free |
| Keyword research, site audit, Search Console pull | Free |

If a subscription is unpaid, the site is **locked**: no AI jobs run until billing is fixed.

---

## 7. Common questions from users

| Question | Short answer |
|---|---|
| "I added my site but nothing is happening." | Research runs on Monday unless they click **Run research**. They also need a business profile and, ideally, Search Console. |
| "Why did my article fail QA?" | Open the ticket and read the QA report. It lists exact fixes. Often the cause is missing or wrong approved facts. |
| "Why is a ticket in Needs human?" | QA failed after all tries, or the facts conflict with the live site, or it is a technical audit finding. |
| "Did it publish my article?" | No. It stops at Ready. The user publishes. |
| "Why did nothing get written this week?" | Not enough credits, the weekly limit was reached, no `todo` tickets, the schedule is off, or the site is locked. |
| "Is my site changed by the scan?" | No. It only reads public pages. |

---

## 8. Where things live in the code

| Topic | File |
|---|---|
| Sign up, onboarding, site creation | `src/app/actions.ts`, `src/app/onboarding/` |
| Website scan | `src/lib/integrations/site-scan.ts` |
| Default settings | `src/lib/site-config.ts` |
| Scheduler (what runs when) | `src/lib/jobs/scheduler.ts` |
| Job queue and worker | `src/lib/jobs/queue.ts`, `src/lib/jobs/worker.ts` |
| Page inventory | `src/lib/agents/inventory.ts` |
| Research and briefs | `src/lib/agents/research.ts`, `brief.ts` |
| Audit | `src/lib/agents/audit.ts` |
| Writer, QA loop | `src/lib/agents/writer.ts`, `qa.ts`, `pipeline.ts` |
| QA code checks and limits | `src/lib/qa/checks.ts`, `limits.ts` |
| AI answer checks | `src/lib/agents/ai-prompts.ts` |
| Credits and plans | `src/lib/credits.ts`, `src/lib/billing/` |
