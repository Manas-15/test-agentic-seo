---
name: changelog
description: Write or update the AgenticSEO changelog (CHANGELOG.md, shown at /changelog). Use when asked to write the changelog, cut a release or version, or add new blog articles to the changelog.
---

# Changelog

The public page `/changelog` renders `CHANGELOG.md` directly. [page.tsx](../../../src/app/(marketing)/changelog/page.tsx) parses the file; [changelog-view.tsx](../../../src/app/(marketing)/changelog/changelog-view.tsx) draws it. Never edit the page to add entries; edit the file.

The page follows the Mintlify changelog best practices:

- Each release is one dated entry: a month label and version on the left, its changes on the right. The `## [x.y.z] - YYYY-MM-DD` heading supplies both, so the date must be real.
- Each `### Group` heading is a **tag** (Added, Changed, Fixed, New articles, ...). Visitors filter by tag with the chips at the top; the choice lives in the URL as `?tags=Added,Fixed`. Use only the standard group names so the filter stays short and useful.
- The right-hand "On this page" list is built from the release headings, so every release needs its own `##` heading.
- A **Copy page** button (with a dropdown: Copy page as Markdown, Open in ChatGPT, Open in Claude) copies the file with hashes and markers removed and relative links made absolute.

## Cut a release

1. Pick the version (semver, currently 0.x): new features → bump minor; only fixes → bump patch.
2. Run `npm run release -- <version>`. It reads commit subjects since the last `<!-- release: ... commit:... -->` marker, groups them (Added / Changed / Fixed / Removed / Deprecated / Security), writes a dated section and sets `package.json` version. Only the new release section is generated; older sections are kept as written.
3. Review the output. Fix awkward wording by hand (customer-facing, plain language, no hashes needed on hand-written lines). Entries without a commit hash are fine.
4. Add screenshots for visible features (see Screenshots). This is part of every release, not optional: before finishing, list the new customer-visible features in the release and either attach a screenshot to each or tell the user which ones you skipped and why.
5. Do not commit or tag unless asked. The script prints the commands: `git commit -m "Release X"` and `git tag -a vX -m "Release X"`.

Run `npm run changelog` to refresh only the `[Unreleased]` section. Note that it rewrites that section, so hand-written lines there are lost; put hand-written lines inside the release section instead.

## Add new blog articles

1. Find articles by date: fetch `https://www.agenticseo.tools/sitemap.xml` and keep `/blog/<slug>` URLs whose `<lastmod>` is the requested day. Ignore `/blog/category/*` and static pages, whose lastmod is just the build time. If none match, say so rather than guessing.
2. Get each real title from the live page `<h1>`.
3. Add a `### New articles` group inside the target release section (before `### Changed`), one line each:
   `- Published [Exact Title](/blog/slug)`
   The page turns `[text](/path)` into a link.
4. Use relative links (`/blog/...`), never the full domain.

## Leave out admin changes

The changelog is public and written for customers. Never list admin-only work: the admin panel or admin pages, admin login, admin tables or modules, admin emails and alerts, AI budgets and platform keys, waitlist approval, internal tooling, tests or refactors. The release script already drops commit subjects (or `;`-separated parts of them) that mention "admin". After running it, read the generated section and delete anything else only staff would care about. If a line mixes both ("Add Featured On admin module and marketing strip"), keep only the customer-visible part ("Add a Featured On strip above the footer").

## Screenshots

Add a screenshot to a line with Markdown image syntax, on the same line as the entry text or alone as its own entry:

`- Added drag-and-drop on the board ![Board with cards being dragged](/changelog/board-dnd.png)`

Save the file under `public/changelog/` (PNG or WebP, about 1600px wide, no private data) and use a root path. Always write real alt text. The page shows it in a rounded frame under the line, and Copy page turns the path into an absolute URL. Use screenshots for visible features only, not for fixes.

### Taking them (do this on every release)

1. From the release's `### Added` and `### Changed` lines, pick the ones that show something new on screen (a page, panel, button, board change). Skip fixes, copy tweaks, billing/back-end and anything with no visible result.
2. Capture each with the browser tools (Claude in Chrome) against the running app or the live site. Marketing pages need no login; app pages need a signed-in demo account, and if none is available, ask the user for the page or a screenshot instead of skipping silently. Never capture private data (emails, real customer sites, keys).
3. Save as `public/changelog/<short-name>.png`, about 1600px wide, and add `![real alt text](/changelog/<short-name>.png)` to the end of that line. One screenshot per release line, two or three per release is plenty.
4. In the final message, say which lines got screenshots and which visible features did not, with the reason.

## Writing entries (best practices)

- One release per date; never merge two releases into one entry or split one across dates.
- Lead each line with what the customer can now do or what no longer breaks, in plain language. No commit hashes, ticket ids or internal names on hand-written lines.
- Keep a line to one sentence. Put detail in a linked page (`[text](/path)`), not in the changelog.
- Group related lines under the existing tags; do not invent a new `###` name unless the filter needs it.

## Interlink entries

Every entry that names a feature should lead to the guide about it, so a reader can go from the change to how to use it.

1. Find the guide: look in `content/docs/<section>/` for the page that covers the feature, and link to it as `/docs/<section>/<slug>`. Only link to pages that exist, and check the path in the sitemap or the file name.
2. Link in the line itself when the feature needs an explanation: `- Share a draft with a reviewer ([how sharing works](/docs/pipeline/review-links))`. Use one link per line unless the entry covers two features.
3. Automatic links: the page also links well-known feature names wherever they appear, from the `GUIDE_LINKS` map in [interlinks.ts](../../../src/lib/interlinks.ts). The same map links terms in the docs guides. In a changelog entry each name links once; in a guide, once per page. Existing `[text](/path)` links are left alone, and a guide does not link to itself. When a release introduces a new feature with its own guide, add its name and path to that map.
4. Do not link to a guide that does not exist yet. If a feature has no guide, leave it unlinked and mention the gap in the final message.
5. Account pages are not guides. Sign-in terms ("sign in", "log in", "login", "Sign-in") link to `/login`, and sign-up terms ("sign up", "Sign-up") link to `/signup`, the same paths the site header uses. Do not send them to the account guide.
6. Cover every term the map can match, not just the ones in the release you are writing. When you add a feature or guide, scan earlier releases too, since the links are added in the view and apply to all entries.
7. Leave links out of the `### New articles` lines, which already link to the article itself.

## Rules

- Keep the heading format `## [x.y.z] - YYYY-MM-DD` and the release marker comment; the parser and the next release depend on them.
- Commit subjects start with a verb (`Add`, `Fix`, `Remove`) so they classify correctly.
- Keep `###` names stable: they are the filter tags on the page.
- After editing, check the page still type-checks: `npx tsc --noEmit -p .`
