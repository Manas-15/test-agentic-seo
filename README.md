# AgenticSEO

AgenticSEO is an AI SEO and answer-engine visibility tool. It plans, writes, checks and publishes articles for a website, and shows whether ChatGPT, Gemini and other AI assistants name the business when buyers ask about its category.

The repository holds three things:

- **The marketing site** at the public domain: landing page, pricing, blog, docs, alternatives, changelog, roadmap, journey, legal pages and free tools.
- **The app**: a multi-tenant workspace where each team adds sites, enters its own keys, and runs the agent pipeline.
- **An MCP server and public agent files**, so AI agents can use AgenticSEO directly and read its docs (`/llms.txt`, `/llms-full.txt`, `/skill.md`).

## Features

- **Keyword research** every week. Scores opportunities from Search Console, DataForSEO, the site inventory and conversions, then writes a brief per opportunity.
- **Writer agent** that turns the next ticket into a readable article from its brief. It does not publish.
- **QA gate** with code checks (reading grade, em dashes, banned phrases, keyword placement, TL;DR, images, alt text, CTA, placeholder links) and an AI editor review that scores intent, voice, accuracy against approved product facts and more. A failed draft is rewritten with the feedback, up to a set limit, then marked "Needs human".
- **Publishing** of QA-passed drafts to WordPress, Ghost, Webflow, Shopify, a GitHub static site, a custom webhook, or by hand.
- **Weekly audits** that compare the last 28 days with the 28 days before. They find drops, page-2 rankings, low CTR and new queries, and open improvement tickets.
- **Conversion-led priorities.** PostHog or Google Analytics show which pages are in sessions that convert. Research and audits rank those topics first.
- **AI assistant prompt tracking.** Lists the prompts buyers type into ChatGPT and Gemini, estimates demand, asks each assistant several times per prompt, reports how often the business is named or cited, and opens tickets for gaps.
- **Daily search performance** from Search Console, with daily trends and the pages moving up or down.
- **X distribution.** After publishing, writes a thread and single posts in the brand voice, checks them, and posts (or waits for approval) through the tenant's own X app.
- **AI usage tracking** for tokens, searches, lookups and screenshots, per job, ticket and day.
- **Lessons.** Active lessons on the business, writer, QA and research go into every agent prompt.
- **Free tools** on the marketing site: AI crawler check, llms.txt generator, schema generator, AI visibility report, page checker, buyer question finder and a test kit.

## The pipeline

| Step | What happens | Code |
|---|---|---|
| 1. Connections | Website (sitemap), Search Console, DataForSEO, built-in ticket board, screenshots, PostHog, publishing target | `src/lib/integrations/*`, Settings page |
| 2. Research (weekly) | Scores opportunities and writes a brief per opportunity. Output: tickets | `src/lib/agents/research.ts`, `brief.ts` |
| 3. Writer | Writes an article from the brief. Does not publish | `src/lib/agents/writer.ts` |
| 4. QA gate | Code checks plus AI editor review. Fail means rewrite, then "Needs human" | `src/lib/qa/checks.ts`, `src/lib/agents/qa.ts`, `pipeline.ts` |
| 5. Publish | QA-passed drafts only. Ticket closes itself | `src/lib/publishers/index.ts` |
| 6. Audits (weekly) | Finds drops, page-2 rankings, low CTR, new queries | `src/lib/agents/audit.ts` |
| 7. Conversions | Reads PostHog to rank pages that convert | `src/lib/agents/inventory.ts` (`syncConversions`) |
| AI assistant prompts | Weekly. Maps prompts to pages, measures visibility in ChatGPT and Gemini | `src/lib/agents/ai-prompts.ts`, `src/lib/prompt-rounds.ts` |
| Search performance (daily) | Pulls Search Console data for the site and each page | `src/lib/agents/gsc-daily.ts`, `src/lib/performance.ts` |
| Distribution: X | Drafts, checks and posts social content after publishing | `src/lib/agents/distribution-x.ts` |
| Teach it | Lessons feed into every agent prompt | `businessBrief()` in `context.ts` |

Agent prompts live in `src/lib/agents/prompts.ts`. They follow the SEO skills (opportunity research, content brief, blog writer, content QA, performance audit) and the notes in `docs/`.

Ticket statuses: `todo` → `writing` → `qa` → (`rewrite` → `qa`)* → `ready` → `publishing` → `published`. Too many QA failures lead to `needs_human`. Technical audit findings start as `needs_human`.

## Tech stack

| Layer | Technology | Version (package.json) |
|---|---|---|
| Framework | Next.js (App Router), React | next 16.4.6, react / react-dom 19.3.0 |
| Language | TypeScript | 5.x |
| Styling and UI | Tailwind CSS 4, shadcn/ui, Radix UI, Lucide icons, Sonner toasts, Motion, next-themes | tailwindcss ^4, radix-ui ^1.8, shadcn ^4.22 |
| Validation | Zod | ^4.6 |
| Database | Drizzle ORM and drizzle-kit (migrations); Postgres in production, embedded PGlite in development | drizzle-orm ^0.45, pglite ^0.5, postgres ^3.4 |
| Auth and security | bcryptjs for passwords, AES-256-GCM for tenant keys, reCAPTCHA | bcryptjs ^3.0 |
| AI providers | Anthropic SDK, plus OpenAI and Google Gemini or any OpenAI-compatible API | @anthropic-ai/sdk ^0.135 |
| MCP server | Model Context Protocol SDK (server side) | @modelcontextprotocol/sdk 1.32.2 (installed, see note below) |
| Browser and screenshots | Playwright (built-in screenshots) | playwright ^1.64 |
| Images and PDFs | sharp (image processing), pdf-lib (PDF output), marked (Markdown) | sharp ^0.35, pdf-lib ^1.17, marked ^18 |
| Billing | Stripe | stripe ^23.1 |
| Email | Resend, Brevo or SendGrid | selected in Settings and env |
| Tests and tooling | Jest 30 with ts-jest, tsx for scripts, ESLint 9 with eslint-config-next | jest ^30.5, tsx ^4.23 |

Runtime: Node.js 20.9 or later, the minimum for Next.js 16.

External services the app calls: Search Console, DataForSEO, Google Autocomplete, Bing Webmaster Tools, SerpApi, Serper, Brave Search, PostHog and Google Analytics 4, ScreenshotOne and Microlink, and the publishing targets (WordPress, Ghost, Webflow, Shopify, GitHub, webhooks).

## Project layout

```
src/app/(marketing)/   public marketing site (home, pricing, blog, docs, tools, legal, ...)
src/app/(auth)/        login, invite, password reset
src/app/sites/         the app: per-site workspace, settings, tickets, insights
src/app/api/           API routes, including the MCP endpoint at /api/mcp
src/lib/agents/        research, writer, QA, audit, prompts and distribution agents
src/lib/qa/            code checks for drafts
src/lib/publishers/    publishing targets
src/lib/integrations/  Search Console, DataForSEO, PostHog, screenshots and more
src/lib/mcp/           MCP server tools
content/               marketing content: blog, docs, alternatives, journey, legal, roadmap
drizzle/               database migrations
scripts/               changelog, release, reset and test scripts
tests/                 Jest tests
docs/                  design notes and setup guides
```

## Run it locally

Requirements: Node.js 20.9 or later and npm.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000, create an account, add a site, then fill in Settings from top to bottom.

No database setup is needed in development. The app uses an embedded Postgres (PGlite) in `./.data`. The background worker (scheduler and agent jobs) runs inside the Next.js server process.

## Environment

Copy `.env.example` to `.env.local`. The main variables are below. Each one is described in the example file.

| Variable | Use |
|---|---|
| `DATABASE_URL` | Postgres URL. Empty means embedded PGlite (development only). |
| `APP_SECRET` | Encrypts tenant keys (AES-256-GCM). Required in production. |
| `APP_URL` | Public URL of the app. Article images are served from `/api/assets/:id`, so it must be public in production. |
| `ADMIN_EMAILS`, `ADMIN_PASSWORD` | Admin accounts. |
| `WORKER_CONCURRENCY` | Parallel agent jobs (default 2). |
| `DISABLE_WORKER` | `true` stops the in-process worker, for extra web instances. |
| `EMAIL_PROVIDER`, `EMAIL_FROM` and the matching provider key | Transactional and lifecycle email (Resend, Brevo or SendGrid). |
| `NEXT_PUBLIC_RECAPTCHA_SITE_KEY`, `RECAPTCHA_SECRET_KEY`, `RECAPTCHA_MIN_SCORE` | Bot protection on public forms. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Sign-in with Google. |
| `X_CLIENT_ID`, `X_CLIENT_SECRET` | X distribution. |
| `GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_APP_PRIVATE_KEY` | GitHub publishing target. |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_STARTER_PRICE_ID`, `STRIPE_PRO_PRICE_ID` | Billing. |

## Tenant setup (Settings)

- **AI model**: provider, model name and API key. Use "Test connection" after you save each key.
- **Business profile**: what the business does, customers, products, approved product facts, prohibited claims, voice, banned phrases, competitors and seed topics. QA fails any business claim that is not in the approved facts.
- **Conversions**: CTAs (every article must link one), conversion pages, and PostHog or Google Analytics 4 details.
- **Google Search Console**: property (for example `sc-domain:example.com`) and a service account key. Add the service account email as a user on the property.
- **Keyword sources**: Search Console, Google Autocomplete, Bing Webmaster Tools (beta) and DataForSEO (paid, optional).
- **SERP data for briefs**: SerpApi, Serper.dev, Brave Search, DataForSEO, or none.
- **Screenshots**: built-in (Playwright and Chromium on the server), Microlink, ScreenshotOne, or none.
- **Publishing**: target type and its fields, auto-publish on or off, live or draft.
- **Schedule and QA rules**: research day, audit day, tickets per run, articles per week, reading grade (default 7), minimum score (32 of 40) and maximum rewrites (default 3).

## Tests

```bash
npm test                  # full Jest suite (tests/)
npm run test:checks       # QA code checks on a sample article
npm run test:x            # X distribution with a fake X API
npm run test:gsc          # Search Console daily pull with a fake Google API
npm run test:stop         # stop button: queued and running jobs
npm run test:prompts      # AI prompt tracking with a fake model
npm run test:sources      # keyword and SERP sources, including live Google Autocomplete
npm run test:parsers      # reading AI answers
npm run test:screenshots  # built-in and Microlink screenshots of sample sites
npm run test:e2e          # full loop with a fake AI model and a local webhook CMS
```

Other `test:*` scripts are listed in `package.json`.

## Agent and public files

- `/llms.txt`: index of the docs, blog, tools and alternatives for AI agents
- `/llms-full.txt`: every public guide and recent post in one file
- `/skill.md`: how an AI agent should use AgenticSEO
- `/sitemap.xml` and `/robots.txt`: public pages are open to search engines and AI crawlers. App pages are private.
- `/api/mcp`: MCP server. Tools: `list_sites`, `list_articles`, `get_article`, `write_article`, `rewrite_article`, `list_tickets`, `create_ticket`, `update_ticket`, `set_ticket_status`, `get_search_performance`. It needs an API token or OAuth sign-in.

## Changelog and releases

[CHANGELOG.md](CHANGELOG.md) is generated from git commit subjects. Each commit becomes one line under Added, Fixed, Changed, Removed or Deprecated. Start commit subjects with a verb such as `Add`, `Fix` or `Remove`.

```bash
npm run changelog         # refresh the Unreleased section
npm run release -- 0.9.0  # cut version 0.9.0: moves Unreleased into it and sets package.json
```

After a release, review `CHANGELOG.md`, then commit and tag as the script prints.

## Production

- Use a real Postgres (`DATABASE_URL`). Migrations run on start. After schema changes run `npm run db:generate`.
- Set `APP_SECRET` and a public `APP_URL`.
- Run one instance with the worker. Extra web instances set `DISABLE_WORKER=true`.
- Build and start with `npm run build && npm start`.
- Built-in screenshots need Chromium on the server: run `npx playwright install --with-deps chromium` once, or use the official Playwright Docker image. Serverless hosts cannot run it, so choose Microlink or ScreenshotOne there.

## Contributing

- Commit subjects feed the changelog, so write them as short imperatives such as "Add ..." or "Fix ...".
- Read `AGENTS.md` before changing code. This project uses a Next.js version with breaking changes from older releases, so check the bundled docs in `node_modules/next/dist/docs/`.
