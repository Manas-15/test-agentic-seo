**Written for:** website owners and developers whose site is a Next.js project in a GitHub repository.

# One-time setup: page content files

AgenticSEO can open a pull request that updates the text of a page on your site. To do this, each page we update must read its text from a content file in your repo. You set this up once per page. After that, our pull requests only change that file, never your layout or code.

## What you need to do

1. **Create the folder** `content/pages/` at the root of your repo (or `src/content/pages/` if your project uses `src/`).

2. **Make the page read its file.** In the page's code, load `content/pages/<name>.md` at build time and use:
   - `title` and `description` from the file for the page's metadata
   - the body (everything below the front matter) as the page's copy

   Any Markdown parser works, for example `gray-matter` with `react-markdown`. Read the file on the server, not in the browser, so the text is in the HTML every visitor and crawler gets.

3. **Add the first file.** For example `content/pages/pricing.md`:

   ```md
   ---
   title: "Pricing"
   metaTitle: "Pricing | Your Brand"
   description: "Plans for teams of every size."
   ---

   Your page copy goes here.
   ```

4. **Tell us the mapping.** Send us the page address (for example `/pricing`) and the file path (for example `content/pages/pricing.md`). We store it against that page and use it for every pull request.

## What we will do

- Open a pull request that changes only the content file, on a new branch.
- Include the ticket title, the reason for the change and our quality checks in the PR description.
- Never merge it. Your team reviews and merges, and your normal deploy publishes it.

## What we will not do

- Change your layout, components or routing.
- Change any image outside `public/pages/`. If a page uses images from your AgenticSEO library, we add them under `public/pages/<page-name>/` and link to them from the content file. Nothing else in `public/` is touched.
- Open a pull request without someone clicking "Send to GitHub" on a ready ticket.

## Checklist before the first pull request

- [ ] `content/pages/` exists in the repo
- [ ] The page reads its title, description and body from the file
- [ ] The page builds and renders the text on the server
- [ ] We have the page address and file path for each page
