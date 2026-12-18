# AI Writer: Infrastructure Guide

**For:** new developers joining the AgenticSEO codebase.
**Purpose:** explain how the article writer is built: the code layout, the runtime, the job queue, the LLM layer, external services, data it stores, configuration, and how to run and debug it.

This is a technical guide. For what the writer does from a user's point of view, read [content/docs/pipeline/writer.md](../content/docs/pipeline/writer.md).

---

## 1. Overview

The writer turns a **ticket** (a planned article) into an **article** (a versioned draft). It is one stage of a larger pipeline:

```
Ticket (todo)
  -> writer (LLM drafts article, saves version N)
  -> QA gate (LLM + deterministic checks, score out of 40)
  -> pass: ready           fail: rewrite (up to maxRewrites times) or needs_human
  -> publish (human decides)
```

The writer never publishes. Every draft passes through QA, and a person decides what goes live.

---

## 2. Technology stack

| Layer | Technology | Where |
|---|---|---|
| Framework | Next.js 16 (App Router), React 19 | `src/app/` |
| Language | TypeScript (strict), ESM | `tsconfig.json` |
| Database ORM | Drizzle ORM | `src/db/schema.ts`, `drizzle/` |
| Database (prod) | Postgres via `postgres` (postgres-js) | `src/db/index.ts` |
| Database (dev) | Embedded Postgres via PGlite, stored on disk | `.data/pglite` |
| Validation | Zod v4 | `src/lib/agents/writer.ts` |
| LLM SDK | `@anthropic-ai/sdk` (also OpenAI, Gemini, OpenAI-compatible) | `src/lib/llm.ts` |
| Browser automation | Playwright (Chromium) | `src/lib/integrations/screenshots.ts` |
| Email | Resend, Brevo or SendGrid | `src/lib/email.ts` |
| Payments | Stripe (credits) | `src/lib/billing/` |
| Tests | Jest (ESM) and `tsx` scripts | `tests/`, `scripts/test-*.ts` |

Writer code files import `"server-only"`, so they can never be bundled into client code. Keep it that way.

---

## 3. Code map

| Concern | File |
|---|---|
| Writer entry point and prompt assembly | [src/lib/agents/writer.ts](../src/lib/agents/writer.ts) (`writeArticle`) |
| Pipeline loop (write, QA, rewrite) | [src/lib/agents/pipeline.ts](../src/lib/agents/pipeline.ts) (`runPipeline`) |
| Prompts (system and output format) | [src/lib/agents/prompts.ts](../src/lib/agents/prompts.ts) |
| Shared context for agents (site, config, db, `llm`, `log`) | [src/lib/agents/context.ts](../src/lib/agents/context.ts) |
| Business brief sent to the model | `businessBrief()` in `src/lib/agents/context.ts` |
| Content facts (live pages, performance, images) | [src/lib/agents/content-context.ts](../src/lib/agents/content-context.ts) |
| Partial patch edits to sections | [src/lib/agents/sections.ts](../src/lib/agents/sections.ts) |
| Pre-write checks | [src/lib/agents/preflight.ts](../src/lib/agents/preflight.ts) |
| QA rules and runner | [src/lib/agents/qa.ts](../src/lib/agents/qa.ts), [src/lib/qa/](../src/lib/qa/) |
| QA auto-fixes | [src/lib/qa/autofix.ts](../src/lib/qa/autofix.ts) |
| Limits (word counts, title length) | [src/lib/qa/limits.ts](../src/lib/qa/limits.ts) |
| LLM client, providers, usage | [src/lib/llm.ts](../src/lib/llm.ts) |
| Retry and backoff | [src/lib/llm-retry.ts](../src/lib/llm-retry.ts) |
| Job queue (claim, run, batch state) | [src/lib/jobs/queue.ts](../src/lib/jobs/queue.ts) |
| Worker loop | [src/lib/jobs/worker.ts](../src/lib/jobs/worker.ts) |
| Scheduler (auto pickup) | [src/lib/jobs/scheduler.ts](../src/lib/jobs/scheduler.ts) |
| Stop signal | [src/lib/jobs/stop.ts](../src/lib/jobs/stop.ts) |
| Credits | [src/lib/credits.ts](../src/lib/credits.ts) |
| Site config and defaults | [src/lib/site-config.ts](../src/lib/site-config.ts) |
| Search Console | [src/lib/integrations/gsc.ts](../src/lib/integrations/gsc.ts) |
| Screenshots | [src/lib/integrations/screenshots.ts](../src/lib/integrations/screenshots.ts), [screenshotone.ts](../src/lib/integrations/screenshotone.ts) |
| Sitemap and page text | [src/lib/integrations/sitemap.ts](../src/lib/integrations/sitemap.ts) |
| Blog covers | [src/lib/blog-cover-store.ts](../src/lib/blog-cover-store.ts) |

---

## 4. Runtime architecture

The writer does **not** run inside an HTTP request. It runs in a background worker inside the same Next.js server process. The worker is started from the Next.js instrumentation hook ([src/instrumentation.ts](../src/instrumentation.ts)), which calls `startWorker()` when the server boots.

```
Browser (user clicks "Write the article")
   -> Server action (src/app/...)
        -> enqueue(db, siteId, "pipeline", payload)   inserts a row in `jobs`
Worker loop (one per server process, started once)
   -> every minute: schedulerTick()  (auto pickup of todo tickets)
   -> claimNext()  takes queued jobs, up to WORKER_CONCURRENCY at once
        -> runJob() -> runPipeline() -> writeArticle() -> runQa()
        -> progress is written to jobs.log and tickets.status
User's browser polls the ticket page and sees status change
```

### 4.1 The job queue

- A job is a row in the `jobs` table with a `type`, `siteId`, `payload`, `status`, `log` and error fields.
- `enqueue()` in [queue.ts](../src/lib/jobs/queue.ts) skips the insert if the same job is already queued or running for that site. This stops double-clicks from starting two writers.
- Job types the writer uses: `pipeline` (write and QA one ticket). Related types in the same queue: `research`, `audit`, `prompts`, `content_review`, `gsc_daily`, and others (see `JOB_TYPES` in [schema.ts](../src/db/schema.ts)).
- Job types in `AI_JOB_TYPES` (includes `pipeline`) are the ones that call an LLM and are billed. Budget checks run on them.

### 4.2 The worker

`startWorker()` in [worker.ts](../src/lib/jobs/worker.ts):

1. Runs once per process (guarded by `globalThis.__agenticSeoWorker`).
2. **Crash recovery at startup:**
   - Any job still `running` is set to `failed` with "Interrupted by a server restart".
   - Tickets in `writing`, `qa` or `rewrite` go back to `todo`.
   - Tickets in `publishing` go back to `ready`.
3. Starts a loop that runs `schedulerTick()` and `claimNext()` with concurrency `WORKER_CONCURRENCY` (default `2`, minimum `1`).

**Implication for deployment:** the worker is in-process. Running several server instances means several workers. The `claimNext()` query prevents two workers taking the same job, but the startup recovery step assumes a single restart. Check this before scaling out.

### 4.3 Scheduler (automatic pickup)

`schedulerTick()` in [scheduler.ts](../src/lib/jobs/scheduler.ts) runs every minute. When `writerAutoPickup` is on for a site, it moves the next `todo` tickets to the writer, limited by `articles the writer picks up per week`. Scheduled jobs are created with `trigger: "schedule"`.

### 4.4 Stopping a job

Stop is cooperative:

- The user clicks **Stop**. The stop request is recorded for the job (the exact storage is in the stop path of the job actions; check `src/lib/jobs/stop.ts` before changing it).
- `throwIfStopped()` is called between steps. `createLlm(..., signal)` accepts an `AbortSignal` for the HTTP call, so an in-flight LLM request can be aborted.
- A stopped run throws `JobStoppedError` (defined in `src/lib/jobs/stop.ts`). Verify in `runJob()` how the ticket status is restored before relying on it.

---

## 5. The pipeline in detail

Entry point: `runPipeline()` in [pipeline.ts](../src/lib/agents/pipeline.ts).

1. **Charge credits (first draft only).** A new article costs `CREDIT_COST.article` (10). If there is no draft yet, `requireSiteCredits` checks the balance. If the writer fails before saving a draft, `refundSiteCredits` gives the credits back. Rewrites and revisions are free.
2. **Choose the start point:**
   - `fixFromQa`: start from the current draft and the fixes listed in its last failed QA report.
   - `reviseWithNotes`: start from the current draft and the open review notes.
   - Otherwise: write from the brief.
3. **Loop up to `qa.maxRewrites + 1` attempts** (default `maxRewrites` is 2, so up to 3 attempts):
   - Set status to `writing` (first attempt) or `rewrite`.
   - `writeArticle()` produces a new article version.
   - Set status to `qa`, run `runQa()`.
   - If QA passes, stop the loop.
   - If the same **facts conflict** appears twice in a row, stop early and set `needs_human`. Rewriting cannot fix conflicting facts.
   - Otherwise pass the draft and its QA report to the next attempt.
   - On the last automatic attempt, the writer removes unsupported sentences instead of rewording them.
4. **Outcome:**
   - Passed: ticket becomes `ready`, `currentArticleId` points to the new article.
   - Not passed: ticket becomes `needs_human` with an explanation (`explainUnfixed`).
   - Any error: ticket returns to `todo` with `lastError` set, and credits are refunded if no draft was saved.

### 5.1 What `writeArticle()` does

Defined in [writer.ts](../src/lib/agents/writer.ts). Roughly, in order:

1. **Preflight** (`preflightWrite`): checks that the site has what it needs (approved facts, screenshots if the outline needs them, and so on).
2. **Outline:** if the ticket has no outline, one LLM call writes it first.
3. **Context gathering:**
   - Live pages of the site (`schema.pages`), ordered by conversions and clicks. Used for internal links and to avoid overlapping pages.
   - Existing page text for refreshes (`fetchPageText`, max 25,000 characters).
   - Search performance (GSC) for rewrites: 28 days ending 3 days ago.
   - Product image library (`assets` with `library = true`).
4. **Brief:** `businessBrief()` builds the stable text prefix: business description, approved product facts, banned words, the site's writing skill, and the ticket brief. It is marked as the stable prefix so Anthropic can cache it between calls.
5. **Generation:** `ctx.llm("writer").text({ system, stablePrefix, prompt, maxTokens: 32000, effort: "medium" })`. The output is parsed with `parseWriterOutput()` (JSON, read with `extractJson`) and validated with Zod (`MetaSchema`, `buildSchema`).
6. **Length and repair:** `topUpLength()` expands short drafts. `repairBeforeSave()` fixes missing required fixes, locked titles and similar issues with a second LLM call.
7. **Images:**
   - Product images are picked by their description (`libraryImages`).
   - Automatic screenshots are taken for pages the article names (`takeSiteScreenshot`).
   - A blog cover is generated if needed (`ensureBlogCover`).
8. **Schema:** JSON-LD is built with `buildSchema()` (`@graph` with Article, FAQ and similar types).
9. **Save:** inserts a new `articles` row with `version = max + 1`, updates `tickets.currentArticleId`.

### 5.2 QA gate

`runQa()` runs deterministic checks and an LLM review (task `qa`, default Haiku). It produces a `qaReports` row with:

- `score` out of 40
- `passed` boolean
- `criticalFails` (blocking problems)
- `requiredFixes` (text the next attempt must fix)

Checks cover intent, structure, product facts, competitor claims, links, images, schema and voice. The rules are built in `buildCheckRules()`. Limits are in `src/lib/qa/limits.ts`.

### 5.3 Partial edits

Revisions and some fixes use **patches**, not full rewrites: `splitSections` breaks the article into sections, the model returns edits for certain sections (`parsePatchAnswer`), and `applyPatch` merges them back. This keeps unchanged text stable across versions.

---

## 6. LLM layer

### 6.1 Providers and models

Configured per site in `config.llm`:

- `provider`: `anthropic` (default), `openai`, `gemini`, or `openai_compatible` (needs a `baseUrl`).
- `model`: default `claude-opus-5-5` for Anthropic.
- `taskModels`: per-task override. Defaults for Anthropic: `writer`, `qa` and `mapping` use `claude-haiku-5-5`. Tasks are `research`, `brief`, `writer`, `qa`, `mapping`.

The API key is a per-site secret (`secrets.llmApiKey`). If it is missing, `createLlm` throws `AI_UNAVAILABLE`.

### 6.2 The `Llm` interface

`createLlm()` in [llm.ts](../src/lib/llm.ts) returns:

- `text(req)`: plain text.
- `json(req, zodSchema)`: parsed and validated JSON.
- `batchJson(key, req, schema, store)`: resumable batched calls, with progress saved on the job.

`LlmRequest` fields: `system`, `prompt`, `stablePrefix` (cached on Anthropic), `json`, `maxTokens`, `effort`.

### 6.3 Anthropic specifics

- Prompt caching: the `stablePrefix` (business brief) is cached between calls within a job. Other providers receive it as plain text.
- Refusal fallback: models in `FALLBACK_MODELS` can use the server-side refusal fallback.
- Usage is reported to `onUsage` with input, output and cache tokens, and stored in `usageEvents`.

### 6.4 Retries

[llm-retry.ts](../src/lib/llm-retry.ts) wraps calls with `withRetry`. It retries transient HTTP errors (rate limits, 5xx), respects `Retry-After`, and gives up after a bounded number of attempts. Stop signals abort the wait.

---

## 7. External services

| Service | Used for | Config | Failure behaviour |
|---|---|---|---|
| LLM provider (Anthropic by default) | Outline, draft, repair, QA | Site secret `llmApiKey`, `config.llm` | Retries, then job fails; ticket to `todo` |
| Google Search Console | Performance data for rewrites | Site GSC service account (`config.gsc`, `gsc-key.ts`) | Falls back to the last daily pull from `gscDaily`, logged in the activity log |
| Playwright Chromium | Screenshots of public pages | Server must run `npx playwright install --with-deps chromium` | Clear error message telling the admin to install it or choose another service |
| ScreenshotOne | Screenshot alternative | Site secret access key | Error surfaced to the job log |
| Site sitemap and pages | Existing page text, internal links | Site URL | Page fetch limited to 25,000 characters |
| DataForSEO / SERP APIs | Research (not in the writer's core path) | Site secrets | Not required by the writer |

---

## 8. Data model

Tables the writer reads or writes (see [src/db/schema.ts](../src/db/schema.ts)):

| Table | Writer's use |
|---|---|
| `tickets` | Status (`todo`, `writing`, `qa`, `rewrite`, `ready`, `needs_human`, ...), `attempts`, `lastError`, `currentArticleId`, `brief`, `targetUrl` |
| `articles` | One row per version: `version`, title, meta title and description, `bodyMarkdown`, `images`, `schema`, `ticketId` |
| `qaReports` | Score, pass flag, critical fails, required fixes, per article |
| `reviewNotes` | Open notes from the human reviewer (status `open` to `applied`) |
| `assets` | Image library (`library = true`) and generated screenshots (`sourceUrl`), stored as base64 |
| `pages` | Live site pages with clicks and conversions |
| `gscDaily` | Daily Search Console numbers |
| `jobs` | Queued and running jobs, log lines, errors |
| `usageEvents` | LLM tokens and cost per call |
| `creditTransactions` | Credit charges and refunds |
| `learnings` | "Teach the app" rules that every later draft follows |

Status flow for a ticket:

```
backlog -> todo -> writing -> qa -> ready -> publishing -> published
                     |   ^
                     v   |
                   rewrite (max maxRewrites)
                     |
                     v
                 needs_human   (also: cancelled)
```

---

## 9. Configuration

### 9.1 Environment variables (`.env.*`)

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Postgres URL. If it is missing or not `postgres...`, PGlite is used. |
| `PGLITE_DIR` | Local DB directory (default `.data/pglite`). `memory://` for in-memory. |
| `APP_SECRET` | Encryption key for site secrets (`src/lib/crypto.ts`). Losing it makes stored keys unreadable. |
| `APP_URL` | Public URL of the app. |
| `WORKER_CONCURRENCY` | Parallel jobs per process (default 2). |
| `ADMIN_EMAILS`, `ADMIN_PASSWORD` | Admin access. |

See [.env.example](../.env.example) for the full list.

### 9.2 Per-site settings

Stored in site config (`src/lib/site-config.ts`), editable in **Settings**:

- `llm`: provider, model, base URL, task models.
- `business`: description, approved product facts, banned words, writing skill.
- `qa.maxRewrites`: number of automatic rewrite attempts (default 2).
- `writerAutoPickup` and the weekly pick-up limit.
- `gsc`: property and service account email.
- `cms`: publishing target (WordPress and others).

Per-site secrets (encrypted) include the LLM API key, the GSC key and the screenshot key.

---

## 10. Credits and billing

- First draft of an article: 10 credits (`CREDIT_COST.article` in [credits.ts](../src/lib/credits.ts)).
- Revisions, rewrites and QA checks: free.
- Refunds happen automatically if the writer fails before saving a draft.
- Sites that are locked (`siteLocked` in `billing/stripe.ts`) cannot start jobs.
- Budget caps create admin alerts (`checkBudgetAlerts`) when AI spend is high.

---

## 11. Local development

```bash
npm install
npx playwright install --with-deps chromium   # for screenshots
cp .env.example .env.development              # then fill in values
npm run dev                                   # Next.js dev server; starts the worker
```

Useful scripts (from `package.json`):

| Script | Purpose |
|---|---|
| `npm run test:parsers` | Parser tests for writer output |
| `npm run test:prompts` | Prompt checks |
| `npm run test:llm-retry` | Retry behaviour |
| `npm run test:stop` | Stop signal handling |
| `npm run test:batch` | Batched LLM calls |
| `npm run test:checks-review` | QA checks |
| `npm run test:screenshots` | Screenshot service |
| `npm run test:publishing` | Publishing adapters |
| `npm run dev:seed-lifecycle` | Seed sample data |
| `npm test` | Jest unit tests (includes `tests/writer-fix-stick.test.ts`) |
| `npm run briefs:clear` | Clear stale briefs |
| `npm run briefs:regen-human` | Regenerate briefs in `needs_human` state |
| `npm run user:reset-password` | Reset a user's password |

Local data lives in `.data/pglite`. Delete the folder to start from an empty database (migrations run again on start).

---

## 12. Debugging a stuck or failed article

1. **Check the ticket:** `status`, `attempts` and `lastError` tell you the last failure.
2. **Check the job log:** the `jobs` row for the site and type `pipeline` has the log lines the writer printed (for example `Writing article for #12`, `QA failed attempt 1 of 3`).
3. **Check QA:** the latest `qaReports` row lists `criticalFails` and `requiredFixes`.
4. **Check usage:** `usageEvents` shows whether calls happened and which model answered.
5. **Common causes:**
   - `AI_UNAVAILABLE`: no LLM key or model set for the site.
   - Credits: "not enough credits" sets the ticket back to `todo`.
   - Facts conflict: approved product facts disagree with live pages. The ticket becomes `needs_human`. Fix the facts in Settings, then rewrite.
   - Screenshot failure: Chromium not installed on the server.
   - Server restart: running jobs are marked failed, and the ticket returns to `todo`. Start it again.
6. **Reproduce in a script:** the `tsx` scripts under `scripts/` run the same code paths with `--conditions=react-server`.

---

## 13. Design rules to keep

- **Never publish from the writer.** Every draft goes through QA and a person decides.
- **Use only approved facts.** Prices, limits and plan details come from `productFacts`, not from the model's memory.
- **Keep versions.** Every write creates a new `articles` row. Never overwrite a previous version.
- **Keep the stable prefix stable.** Changing the brief layout on every call disables prompt caching and raises cost.
- **Stop must be respected.** Pass the `signal` into every LLM call and check `throwIfStopped()` between steps.
- **Charge once.** Credits are charged for the first draft only, and refunded when no draft is saved.
- **Server-only.** Any file that touches secrets, the DB or Playwright must import `"server-only"`.

---

## 14. Open questions for the team

- The worker runs inside each Next.js process. Confirm how many instances run in production, and whether startup recovery is safe with more than one.
- `APP_SECRET` rotation: there is no documented procedure for re-encrypting site secrets. Read [src/lib/crypto.ts](../src/lib/crypto.ts) for how the key is used.
- Unverified in this guide: the exact status restored after a Stop, and whether `writerAutoPickup` uses the same job path as manual clicks. Confirm both in code before relying on them.
- Screenshot service fallback: confirm which option is the default for production hosts without Chromium.

---

**Related docs:**
- [How AgenticSEO works](how-agenticseo-works.md)
- [Writer (user guide)](../content/docs/pipeline/writer.md)
- [QA gate](../content/docs/pipeline/qa-gate.md)
- [Publishing](../content/docs/pipeline/publishing.md)
