import "server-only";
import { MARKETING_URL, SITE_URL } from "@/lib/company";
import { DOC_SECTIONS, getDoc, getDocMarkdown, getDocs } from "@/lib/content";
import { loadPost, loadPostMarkdown, loadPosts } from "@/lib/blog/store";
import { getAlternatives, getJourneyChapters, getLegalPages, PILLARS } from "@/lib/content";

// Markdown versions of the public guides and blog posts, for AI agents and anyone who asks for text/markdown.
// Every page: /docs/<section>/<slug>.md and /blog/<slug>.md. The same text is served for an Accept: text/markdown request.

export const LLMS_DIRECTIVE = `> For the complete documentation index, see [llms.txt](${MARKETING_URL}/llms.txt). Full text of every guide: [llms-full.txt](${MARKETING_URL}/llms-full.txt).`;

export type AgentPage = { title: string; description: string; body: string };

/** Drops a leading "# Title" line from a body, because the page writes its own heading. */
function stripLeadingH1(body: string): string {
  return body.replace(/^\s*#\s+[^\n]*\n+/, "");
}

/** Root-relative links (/pricing) become absolute, so they still work once the page is copied out of the site. */
export function absoluteLinks(body: string): string {
  return body.replace(/\]\((\/(?!\/)[^)\s]*)\)/g, `](${MARKETING_URL}$1)`);
}

/**
 * Plain-text form of links to other sites, for the full-text file: "label (host)" and bare hosts. Agents then do not
 * fetch third-party pages, and redirects and dead example URLs stop showing up as broken links.
 */
export function externalLinksAsText(body: string): string {
  const ours = new Set([new URL(MARKETING_URL).hostname, new URL(SITE_URL).hostname]);
  const host = (url: string) => {
    try {
      return new URL(url).hostname;
    } catch {
      return undefined;
    }
  };
  return body
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (m, label: string, url: string) => {
      const h = host(url);
      return !h || ours.has(h) ? m : `${label} (${h})`;
    })
    .replace(/https?:\/\/[^\s`)\]<>"']+/g, (url) => {
      const h = host(url);
      return !h || ours.has(h) ? url : h;
    });
}

export function renderAgentPage(page: AgentPage): string {
  return [`# ${page.title}`, "", `> ${page.description}`, "", LLMS_DIRECTIVE, "", absoluteLinks(stripLeadingH1(page.body).trim()), ""].join("\n");
}

// Free tools on the marketing site (static pages, listed in the sitemap).
const TOOLS = [
  { slug: "", title: "Free tools", description: "Free tools to check AI search visibility, llms.txt, schema and page answers." },
  { slug: "ai-crawler-check", title: "AI crawler check", description: "See whether AI crawlers such as GPTBot and ClaudeBot can read your site." },
  { slug: "llms-txt", title: "Free llms.txt generator", description: "Make an llms.txt file in a minute and copy it to the root of your domain." },
  { slug: "schema", title: "Schema markup generator", description: "Create valid JSON-LD schema for an FAQ page, an article or your company." },
  { slug: "page-checker", title: "Page checker", description: "Check how a page reads to AI assistants and what to fix." },
  { slug: "buyer-questions", title: "Buyer questions", description: "Find the questions buyers ask AI assistants about your category." },
  { slug: "test-kit", title: "Test kit", description: "Test how ChatGPT and Google AI talk about your business." },
];

// The homepage in markdown. The proxy serves it for / and /index.md when the client asks for text/markdown.
const HOME_PAGE: AgentPage = {
  title: "AgenticSEO",
  description: "AgenticSEO checks whether ChatGPT, Gemini and Google AI name a business, then writes and checks the pages that close the gap.",
  body: [
    "AI agents check whether ChatGPT and Gemini name your brand, find the buyer prompts you lose to competitors, then write and QA the pages that close the gap, ready for you to publish.",
    "",
    "## Start here",
    "",
    "- [Pricing](/pricing): Plans and credits",
    "- [Docs](/docs): How to set up and use AgenticSEO",
    "- [Free tools](/tools): AI crawler check, llms.txt generator, schema checker, page checker",
    "- [Blog](/blog): Guides on AI search visibility",
    "- [Changelog](/changelog): What changed in each release",
    "",
    "## For AI agents",
    "",
    "- [llms.txt](/llms.txt): Index of every guide and blog post, in markdown",
    "- [llms-full.txt](/llms-full.txt): Full text of every guide and blog post",
    "- [Agent skill](/skill.md): How an AI agent should use AgenticSEO",
    "- [MCP server](/.well-known/mcp.json): Discovery file for the MCP server, which needs an API token or OAuth sign-in",
    "",
  ].join("\n"),
};

/** The markdown page for a public path such as /docs/get-started/introduction or /blog/some-post, or undefined. */
export async function agentPageFor(pathname: string): Promise<AgentPage | undefined> {
  if (pathname === "/home") return HOME_PAGE;
  const doc =pathname.match(/^\/docs\/([a-z0-9-]+)\/([a-z0-9-]+)\/?$/);
  if (doc) {
    const page = getDoc(doc[1], doc[2]);
    const body = getDocMarkdown(doc[1], doc[2]);
    if (!page || body === undefined) return undefined;
    return { title: page.meta.title, description: page.meta.description, body };
  }
  const blog = pathname.match(/^\/blog\/([a-z0-9-]+)\/?$/);
  if (blog) {
    const post = await loadPost(blog[1]);
    const body = await loadPostMarkdown(blog[1]);
    if (!post || body === undefined) return undefined;
    return { title: post.meta.title, description: post.meta.description, body };
  }
  return undefined;
}

export async function llmsTxt(): Promise<string> {
  const docs = getDocs();
  const posts = (await loadPosts()).slice(0, 40);
  const docLines = DOC_SECTIONS.flatMap((s) => {
    const guides = docs.filter((d) => d.section === s.slug);
    if (guides.length === 0) return [];
    return [`### ${s.name}`, "", ...guides.map((d) => `- [${d.meta.title}](${MARKETING_URL}${d.href}.md): ${d.meta.description}`), ""];
  });
  return [
    "# AgenticSEO",
    "",
    "> AgenticSEO is an AI SEO and answer-engine visibility tool. It plans, writes, checks and publishes articles for a website, and shows whether ChatGPT, Gemini and other AI assistants mention the business.",
    "",
    "AgenticSEO also has an MCP server for AI agents, so they can use its tools directly instead of scraping pages.",
    "",
    "## Docs",
    "",
    ...docLines,
    "## Blog",
    "",
    ...posts.map((p) => `- [${p.meta.title}](${MARKETING_URL}/blog/${p.slug}.md): ${p.meta.description}`),
    "",
    "## Product",
    "",
    `- [Pricing](${MARKETING_URL}/pricing): Plans and credits`,
    `- [Free tools](${MARKETING_URL}/tools): AI crawler check, llms.txt generator, schema checker, page checker`,
    `- [Alternatives](${MARKETING_URL}/alternatives): How AgenticSEO compares with other tools`,
    `- [Changelog](${MARKETING_URL}/changelog): What changed in each release`,
    `- [Agent skill](${MARKETING_URL}/skill.md): How an AI agent should use AgenticSEO`,
    `- [MCP server](${SITE_URL}/.well-known/mcp.json): Discovery file for the MCP server, which needs an API token or OAuth sign-in`,
    "",
    "## Free tools",
    "",
    ...TOOLS.map((t) => `- [${t.title}](${MARKETING_URL}/tools${t.slug ? `/${t.slug}` : ""}): ${t.description}`),
    "",
    "## Alternatives",
    "",
    ...getAlternatives().map((a) => `- [${a.meta.competitor} alternatives](${MARKETING_URL}/alternatives/${a.slug}): ${a.meta.description}`),
    "",
    "## Blog categories",
    "",
    ...PILLARS.map((p) => `- [${p.name}](${MARKETING_URL}/blog/category/${p.slug}): ${p.description}`),
    "",
    "## Journey",
    "",
    `- [The journey](${MARKETING_URL}/journey): How AgenticSEO was built, day by day`,
    ...getJourneyChapters().map((c) => `- [${c.meta.title}](${MARKETING_URL}/journey/${c.slug}): ${c.meta.description}`),
    "",
    "## Legal",
    "",
    ...getLegalPages().map((l) => `- [${l.meta.title}](${MARKETING_URL}/legal/${l.slug}): ${l.meta.description}`),
    "",
  ].join("\n");
}

export async function llmsFullTxt(): Promise<string> {
  const parts: string[] = ["# AgenticSEO: full documentation", "", `> Every public guide and blog post on AgenticSEO, in one file. Index: ${MARKETING_URL}/llms.txt`, ""];
  for (const d of getDocs()) {
    const page = await agentPageFor(d.href);
    if (page) parts.push("---", "", renderAgentPage(page));
  }
  for (const p of (await loadPosts()).slice(0, 40)) {
    const page = await agentPageFor(`/blog/${p.slug}`);
    if (page) parts.push("---", "", renderAgentPage(page));
  }
  return externalLinksAsText(parts.join("\n"));
}

export function skillMarkdown(): string {
  return [
    "# AgenticSEO agent skill",
    "",
    "> How an AI agent should work with AgenticSEO: read its docs, then call its MCP tools for sites, articles, tickets and search performance.",
    "",
    `Documentation index: ${MARKETING_URL}/llms.txt`,
    "",
    "## When to use AgenticSEO",
    "",
    "Use AgenticSEO for a website's SEO and AI-search visibility: finding content opportunities, writing and checking articles, tracking whether AI assistants name the business, and reading search performance from Google Search Console.",
    "",
    "## Connect",
    "",
    `The MCP server is at ${SITE_URL}/api/mcp (also ${SITE_URL}/mcp). It is Streamable HTTP and requires authentication:`,
    "",
    "- Personal API token (headless): send `Authorization: Bearer <token>`. The user creates the token in Account > API tokens.",
    "- OAuth: connect without a token and sign in when prompted. Protected resource metadata: " + `${SITE_URL}/.well-known/oauth-protected-resource`,
    "",
    "Example for Claude Code:",
    "",
    "```",
    `claude mcp add --transport http agenticseo ${SITE_URL}/api/mcp --header "Authorization: Bearer <token>"`,
    "```",
    "",
    "## Tools",
    "",
    "- `list_sites`: the user's sites",
    "- `list_articles`, `get_article`: articles for a site and their content",
    "- `list_tickets`, `create_ticket`, `update_ticket`, `set_ticket_status`: the work queue (tasks for an article or a site)",
    "- `write_article`, `rewrite_article`: have the writer draft a ticket's article, or rewrite its draft with review notes. Drafts are never published by these tools.",
    "- `get_search_performance`: Search Console clicks, impressions and positions for a site",
    "",
    "## Rules for agents",
    "",
    "- Read the page you are about to act on first; use the `.md` version of a docs or blog URL for clean text.",
    "- Do not publish or change an article without the user's approval.",
    "- Never ask a user to paste a token into chat. They should set it in their own MCP client configuration.",
    "",
  ].join("\n");
}
