# Scope: Publishing page changes to a customer's website

**Written for:** the AgenticSEO team (product, support, developers) who decide how finished work reaches a customer's site.
**Status:** draft for review. Based on the code on branch `markdown-import-format` as of 2026-12-09. Not yet tested end to end on a live customer site.

---

## 1. The problem

The writer used to treat every ticket as a blog article. Every output got a TL;DR, an FAQ, and an article cover, even when the ticket was about a product, pricing or landing page. The customer's site then received copy that did not belong on that page.

Two kinds of change now exist, and they reach the customer's site in different ways:

| | **Blog article** | **Page change** |
|---|---|---|
| What it is | A new article, or a rewrite of an article under `/blog/` | A change to any other page: pricing, features, tools, landing pages, templates |
| Writer output | Full article: TL;DR, body, FAQ, cover, meta | Page copy only: no TL;DR, no FAQ, no cover. The page's own structure and wording are kept where the brief does not ask to change them |
| How it is detected | `targetUrl` starts with `/blog/` | Any `targetUrl` outside `/blog/` (`isPageUrl` in `src/lib/agents/content-context.ts`) |
| Where it is delivered | A `.md` file (standard or 1ai.tools layout), or WordPress | Only WordPress can update an existing page automatically. Everywhere else, a person must copy it into the site |

## 2. What is already fixed

- **Writer and QA know the difference.** `isPageUrl` decides the mode. In page mode the writer is told "This is a page, not a blog article" and is forbidden to add a TL;DR, FAQ or cover (`src/lib/agents/writer.ts`, around lines 576 to 680). QA skips the TL;DR and FAQ checks for pages (`src/lib/qa/checks.ts`, around line 390).
- **Covers.** A page does not get a generated article cover. A page that already shows its own image keeps that image.
- **Tests.** `tests/page-rule.test.ts` passed on 2026-12-09 (3 of 3). The full suite has not been run for this scope.

## 3. Publishing paths, by site type

### 3.1 Blog articles

1. The article reaches **Ready** after QA passes (`docs/how-agenticseo-works.md`, section 4).
2. A person downloads the article as Markdown. The format depends on the site:
   - **Default** (`standard`): front matter (title, slug, metaTitle, description) and the body. Same format as `content/blog`.
   - **1ai.tools** (`1ai-tools`): front matter with excerpt, kind, audience, metaTitle, metaDescription, author. The intro is the text before the first `##`; the FAQ comes from the article's FAQ list. Chosen automatically for `1ai.tools` and its subdomains (`src/lib/markdown-format.ts`), or by hand in Settings.
3. The file is imported through the admin app (blog import).
4. **WordPress sites** can skip the file. `publishTicket` in `src/lib/publishers/index.ts` sends the article straight to WordPress as a draft or published post.

### 3.2 Page changes

| Site type | Today | Gap |
|---|---|---|
| **WordPress** | `publishTicket` updates the existing page for ticket types `refresh`, `snippet` and `internal_links`, found by `targetUrl`. If it cannot find the page, the publish fails with a message. | `landing_page`, `comparison` and `new_content` tickets for a page address are sent as **new posts**, not as pages. |
| **1ai.tools and other sites with a file import** | Markdown export only. The format is a blog article format. | There is no page import. The file carries no target URL, so the importer cannot tell which page to change. |
| **Static sites, custom sites, "manual"** (`cmsType = manual`) | Nothing is sent. The ticket shows the copy for a person to paste. | Nothing tracks whether the page was changed or whether the change went live. |
| **Next.js static site on GitHub** (e.g. wakeupsales.com) | Not supported. The user copies text by hand. | Planned: "Create pull request" from a Ready ticket. See section 3.3. |

### 3.3 Planned: GitHub pull request for a static site

**Who:** a user whose site is a Git repository (for example a Next.js site).
**What:** on a Ready ticket, the user clicks **Create pull request**. AgenticSEO writes the change to a new branch in the user's repo and opens a PR. The user reviews and merges it. Nothing reaches the live site without a merge.

**Already built:** "Connect with GitHub" in Settings > Integrations. The user installs the AgenticSEO GitHub App and picks repositories. The site stores the installation id, and the app can create short-lived tokens and list repositories (`src/lib/integrations/github-app.ts`, `src/app/api/integrations/github/callback/route.ts`).

**Built for page changes (2026-12-11):** the repo file mapping (saved per page in the site config, `githubPageFiles`), the "Repo file for this page" field on the ticket, and a pull request that writes the page's content file (`createPagePullRequestAction`). Pages with images are supported: images go to `public/pages/<slug>/` in the repo and the copy links to them. Tested end to end against a fake GitHub API (`tests/page-pr-flow.test.ts`).

**Also built (2026-12-11):** a second click adds a commit to the open PR (no second PR); the PR number, link and state are stored on the ticket (`tickets.github_pr`, migration 0038); the scheduler checks open PRs every 15 minutes and marks the ticket Published when the PR is merged, or records it as closed so the next click opens a new one.

**Not built:** the same PR tracking for blog article PRs (they still open a new PR each click and are not tracked), a CI build check before the PR is opened, webhooks (polling only).

**Flow (proposed):**
1. User clicks **Create pull request** on a Ready ticket. The button shows only when GitHub is connected and a repo is chosen.
2. The app reads the repo's default branch and creates `agenticseo/<ticket-slug>` from its latest commit.
3. The app commits the change to the mapped file and opens a PR titled after the ticket, with the reason and QA notes in the body.
4. The ticket stores the PR number and URL and shows them. It stays Ready until the PR is merged. A merge marks the ticket Published and records the live URL.
5. A second click on the same ticket updates the existing PR, not a new one.

**Flow without a repo clone (GitHub API only):**
1. Read the repo's default branch and its latest commit SHA.
2. Create the branch `agenticseo/<ticket-slug>` from that SHA.
3. Read the mapped file at its path. The response gives the current content and its blob SHA.
4. Commit the new content to the branch. Send the blob SHA with the commit, so GitHub rejects the write if the file changed since we read it. Nothing is overwritten silently.
5. Open a PR from the branch into the default branch. The title and body carry the ticket title, the reason and the QA notes.
6. Store the PR number and URL on the ticket. A second click updates the existing PR.

**What the user gets:** a normal PR with a diff of the mapped file. Merging it puts the change on the base branch. The live site changes on the user's usual deploy.

**Option A vs B for this flow:**
- **Option A (content file):** the whole file is replaced with the writer's output. No knowledge of the page's code is needed.
- **Option B (page JSX):** only the text is changed, found in the fetched file. Works through the API, but a broken edit is only found after the merge, since the build is not checked.

**Conflicts:** the branch starts from the latest base commit. A conflict happens only if someone changes the same file while the PR is open. The ticket shows GitHub's mergeable state and marks a conflict.

**Permissions needed:** Contents and Pull requests, read and write (section 3.5). No other permission is needed for this flow.

**Mapping:** built as option A (section 3.6).

**Blockers and challenges:** see section 3.4.

### 3.4 Blockers and challenges for the GitHub PR feature

| # | Blocker | Why it matters | Possible fix |
|---|---|---|---|
| 1 | **GitHub App permissions.** The app may only have read access. PRs need "Contents: read and write" and "Pull requests: read and write". | Without them, the PR call fails. | Change the app's permissions in GitHub. Every customer who already connected must accept the new permissions. |
| 2 | **Page to file mapping.** A Next.js site can have `app/pricing/page.tsx`, route groups, dynamic routes, `.mdx`, or content loaded from JSON or a CMS. | Guessing the file from the URL is unreliable. Writing to the wrong file breaks the site or changes nothing. | Ask the user once per page to pick the file (or a content file). Search the repo only to suggest candidates. |
| 3 | **Page content is code, not text.** Page copy lives in JSX or in a `metadata` export. Markdown cannot be pasted in directly. | A bad edit breaks the build. Title, meta and JSON-LD are in code, not in body text. | Write page copy to a content file (for example `content/pages/pricing.md`) that the page already reads, or convert to JSX in a controlled way. Choose one before building. |
| 4 | **We cannot test the user's build.** We do not run their repo or their CI. | A PR can look right and still fail the build. | Show the CI result on the ticket once the PR exists. Ask the user to enable CI on their repo. Test with a sample Next.js repo of our own. |
| 5 | **Images.** Articles use images from the app's library, which must be committed as binary files under `public/`. | Binary upload via the API is more work, and the path must match what the page uses. | Phase 2. For the first release, page changes without new images. |
| 6 | **Base branch moves.** The user may change the file after we branch. | A PR can conflict or overwrite newer edits. | Always branch from the latest default branch at PR time. Replace only the mapped section, not the whole file, where possible. Report conflicts on the ticket. |
| 7 | **Duplicate PRs.** Double clicks or retries can open two PRs. | Confusing, and the user has to close one. | Store the PR number on the ticket and reuse it. Lock the button while the request runs. |
| 8 | **Knowing when a PR is merged.** The ticket must move to Published after the merge. | Polling is slow and costs API calls. A webhook needs a public URL and a secret. | Use the GitHub webhook `pull_request` (closed and merged) with a shared secret. Polling as a fallback. |
| 9 | **Token handling.** Installation tokens last 1 hour. The app private key must stay secret. | A leaked key lets anyone act as the app on every connected repo. | Create tokens only when needed and never store them. Keep the key in the server environment only. |
| 10 | **Access scope.** The user picks which repos the app can see. An org may need an admin to approve the install. | The PR fails if the chosen repo is not in the install, or the install is pending. | Show the repos the app can see. Show a clear error when the install is pending or the repo is missing. |
| 11 | **Rate limits and outages.** GitHub limits API calls and can be slow. | A PR can fail halfway: branch made, commit not. | Make each step safe to retry. Record each step on the ticket. Clean up or reuse the branch on retry. |
| 12 | **Consent before writing to a customer's repo.** | An automatic PR the user did not ask for is a serious trust problem. | Only a user click creates a PR. No automatic PRs in the first release. |
| 13 | **Multiple repos or a monorepo.** | The app may not know which repo holds the site. | One default repo per site. Ask the user when more than one is installed. |
| 14 | **Testing without a real account.** | Hard to test OAuth and PRs without a test GitHub App and a test repo. | Create a test GitHub App and a sample Next.js repo before coding the PR step. Unit-test the file-change logic. |

### 3.5 Setup steps for the GitHub App (operator, once)

Done by the AgenticSEO operator in GitHub. No code changes.

1. Open the GitHub App settings: GitHub > Settings > Developer settings > GitHub Apps > the AgenticSEO app.
2. Open **Permissions & events** > **Repository permissions**.
   - **Contents:** Read and write (was Read only, if it was set up that way).
   - **Pull requests:** Read and write (new).
   - **Metadata:** Read only (required by GitHub, leave as is).
   - Leave every organisation and account permission at No access unless a later step needs it.
3. Under **Subscribe to events**, tick **Pull request** (needed to see when a PR is merged).
4. Under **Webhook**, set the URL to `<app URL>/api/integrations/github/webhook` and set a secret. Save the secret as `GITHUB_WEBHOOK_SECRET` in the server environment. (The webhook route is built later; the URL can be set now.)
5. Save changes. GitHub may ask to confirm the new permissions.
6. Tell every connected customer: GitHub emails the account owner (or org admin) to accept the new permissions. Until they accept, PR creation fails with a permissions error. The app should show this error on the ticket, not a generic failure.
7. Check the app's private key and app ID are still set in the server environment (`GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_APP_SLUG`). Do not change them.

Test it once with a sample repo owned by us before any customer repo is touched.

### 3.6 How a page change is written to the repo (decision needed)

Three options. The choice decides how much the customer must change on their site.

| Option | What AgenticSEO writes | Customer change | Risk |
|---|---|---|---|
| **A. Content file (recommended)** | `content/pages/<name>.md` (title, meta, body). The page's component reads this file. | One-time: the page code reads the file. We provide a snippet or a PR template for it. | Low. We never touch layout code. Only copy changes. |
| **B. Edit the page's JSX directly** | The text inside `app/<route>/page.tsx`, found by the mapped file path. | None, but the site must match what we expect. | High. A wrong edit breaks the build. Hard to undo cleanly. |
| **C. Both, chosen per page** | A for pages set up with a content file, B for others. | Only for pages on option A. | Medium. Two code paths to maintain and test. |

**Decision (2026-12-11): option A.** Start with the wakeupsales.com page as the first case. Set up its content file once, then the PR flow only ever changes that file. The customer-facing setup note is in `docs/customer-note-page-content-setup.md`.

Open question for the customer: will they accept a one-time change to the page code? If not, option B is the only path, and it needs a stricter test (build the site in CI before the PR is opened).

## 3.7 Delivery phases

**Phase 1: blog articles and listicles only.**
- The tool writes, checks (QA) and publishes only tickets whose address is under `/blog/`, including listicles.
- Blog delivery paths stay as they are: the Markdown file for import, and WordPress where connected.
- Tickets for any other address are not picked up for writing. They stay in the plan with a note: "Page changes come in a later phase."
- Ships without the GitHub PR feature.

**Phase 2: other pages (not blog).**
- Adds page tickets: pricing, features, tools, landing pages and templates, using the page rules in section 2.
- Adds page delivery: the GitHub PR flow (section 3.3) and the page-to-file mapping (section 3.6).
- Depends on the GitHub App setup (section 3.5) and the decision on content files.

**Exit criteria for phase 1:** blog and listicle tickets pass QA and reach Ready or Published without manual copy-paste. No page ticket is written or published.

## 4. Proposed scope for the next release

**In scope**

1. **Page delivery format.** A page change is exported as a plain-text block with: target URL, the page's title and meta description, the H1, the new body, and a short note of what changed and why. No front matter that only a blog importer understands. (New export format, same "Download" button.)
2. **Ticket type rule for WordPress.** A ticket with a non-`/blog/` address that is `landing_page` or `comparison` updates that page when it exists. It creates a post only when there is no address. Fix this in `publishTicket` (`UPDATES_EXISTING` set, `src/lib/publishers/index.ts`).
3. **Manual "mark as published".** For manual sites, a person can record the live URL. This sets the ticket to `published` and keeps the copy the writer produced, so the change can be checked later by the audit.
4. **Publish checks for pages.** Before a page change is marked ready, QA confirms the target URL is outside `/blog/`, has no TL;DR, FAQ or cover, and keeps the existing title and meta where the brief locks them.
5. **Tests.** Extend `tests/page-rule.test.ts` for the new export and the WordPress update rule. Add an end-to-end check for one page change on WordPress.

**Out of scope for now**

- Automatic publishing to static sites by commit or by PR merge without a user click (section 3.3 uses a user click and a PR, and the PR must be merged by the user).
- Shopify, Webflow or any new CMS. The publisher service is built to take them later (`src/lib/publishers/index.ts`), but none is planned for this release.
- Changing the blog import format or the 1ai.tools layout.
- Rewriting the writer prompts beyond the page rule that already exists.

## 5. Decisions needed

1. **Who pastes page changes on manual sites?** The customer, or the AgenticSEO team through support? Recommendation: the customer, with the page export and a "mark as published" button.
2. **Should `landing_page` and `comparison` tickets for an existing URL update that page on WordPress, or always create a new post?** Recommendation: update when a page address exists; create a post only when there is none. This changes today's behavior, so it needs a sign-off.
3. **Does 1ai.tools need page changes at all?** Its importer takes articles only. If not, page changes for that site are manual.

## 6. Acceptance criteria

- A ticket for `/pricing` produces page copy with no TL;DR, FAQ or cover, on every site type.
- A ticket for `/blog/...` still produces the full article and the existing import file.
- On WordPress, a `landing_page` ticket for an existing page updates that page. Without an existing page it creates one, and the UI says which happened.
- On a manual site, a page change can be downloaded and marked as published with its live URL.
- `npx jest tests/page-rule.test.ts` and the new export tests pass.

## 7. Risks

- **Wrong target.** A page change to the wrong URL overwrites a live page. Mitigation: the WordPress update must find the page by its address and refuse to guess. It already does this for existing URLs.
- **Lost wording.** Page copy the customer wrote can be replaced. Mitigation: keep the page's own wording where the brief does not ask to change it, and store the previous version in the ticket.
- **Two sources of truth.** A manual page change may go live in a different form than the export. Mitigation: the audit reads the live page, so drift shows up as a new ticket.
