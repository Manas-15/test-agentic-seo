// Terms that link to the page about them. Used by the docs (each term once per guide) and the changelog
// (each term once per entry). Keys are matched as whole words, case-sensitively, so list each capitalisation.
export const GUIDE_LINKS: Record<string, string> = {
  // Sign-in and sign-up go to the app's own pages, as in the site header.
  "Sign-up": "/waitlist",
  "Sign up": "/waitlist",
  "sign up": "/waitlist",
  "sign-up": "/waitlist",
  "Sign in": "/login",
  "sign in": "/login",
  "Sign-in": "/login",
  "sign-in": "/login",
  "Log in": "/login",
  "log in": "/login",
  "Login": "/login",
  "login": "/login",
  "Continue with Google": "/login",
  "Log out": "/docs/app/account-and-sign-in",
  "log out": "/docs/app/account-and-sign-in",
  "Account and sign-in": "/docs/app/account-and-sign-in",
  // Getting started.
  "onboarding": "/docs/get-started/quickstart",
  "Onboarding": "/docs/get-started/quickstart",
  "Quickstart": "/docs/get-started/quickstart",
  "What is AgenticSEO": "/docs/get-started/introduction",
  "How it works": "/docs/get-started/how-it-works",
  "AI is included": "/docs/get-started/bring-your-own-key",
  // Billing and help.
  "Plans and billing": "/docs/account/plans-and-billing",
  "billing": "/docs/account/plans-and-billing",
  "site limits": "/docs/account/plans-and-billing",
  "Credits": "/docs/account/ai-usage",
  "credits": "/docs/account/ai-usage",
  "Support": "/docs/app/support",
  "Contact support": "/docs/app/support",
  "Help page": "/docs/app/guided-tour",
  "Guided tour": "/docs/app/guided-tour",
  // The dashboard.
  "Notifications": "/docs/app/profile-and-notifications",
  "notifications": "/docs/app/profile-and-notifications",
  "Profile and notifications": "/docs/app/profile-and-notifications",
  "Emails": "/docs/app/emails",
  "emails": "/docs/app/emails",
  "Settings": "/docs/app/settings",
  "settings": "/docs/app/settings",
  "board view": "/docs/app/ticket-board",
  "Board view": "/docs/app/ticket-board",
  "Your article plan": "/docs/app/ticket-board",
  "tickets": "/docs/app/ticket-board",
  "Tickets": "/docs/app/ticket-board",
  "ticket": "/docs/app/ticket-board",
  "Content calendar": "/docs/app/content-calendar",
  "content calendar": "/docs/app/content-calendar",
  "Keywords": "/docs/app/keywords",
  "keywords": "/docs/app/keywords",
  "Words we use": "/docs/app/words-we-use",
  "Images": "/docs/app/image-library",
  "images": "/docs/app/image-library",
  "Google indexing": "/docs/app/indexing",
  "indexing": "/docs/app/indexing",
  "Google search results": "/docs/app/search-performance",
  "AI answers": "/docs/app/insights",
  "Article visibility": "/docs/app/content-impact",
  "Site health": "/docs/app/site-health",
  "Existing articles": "/docs/app/existing-articles",
  "existing articles": "/docs/app/existing-articles",
  // AI visibility.
  "Prompt library": "/docs/ai-visibility/prompt-library",
  "Prompts": "/docs/ai-visibility/prompts",
  "prompts": "/docs/ai-visibility/prompts",
  "Mention rate": "/docs/ai-visibility/mention-rate",
  "mention rate": "/docs/ai-visibility/mention-rate",
  "Competitors": "/docs/ai-visibility/competitors",
  "Gaps": "/docs/ai-visibility/gap-tickets",
  // Connections.
  "Search Console": "/docs/connections/search-console",
  "search console": "/docs/connections/search-console",
  "Analytics": "/docs/connections/analytics",
  "analytics": "/docs/connections/analytics",
  "Screenshots": "/docs/connections/screenshots",
  "screenshots": "/docs/connections/screenshots",
  "Keyword sources": "/docs/connections/keyword-sources",
  // Content and publishing.
  "Keyword research": "/docs/pipeline/keyword-research",
  "Improving existing pages": "/docs/pipeline/audits",
  "audits": "/docs/pipeline/audits",
  "quality check": "/docs/pipeline/qa-gate",
  "Quality check": "/docs/pipeline/qa-gate",
  "review links": "/docs/pipeline/review-links",
  "publishing": "/docs/pipeline/publishing",
  "Publishing": "/docs/pipeline/publishing",
};

const KEYS = Object.keys(GUIDE_LINKS).sort((a, b) => b.length - a.length);
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&");
const TERM_PATTERN = new RegExp(`\\b(${KEYS.map(escapeRegex).join("|")})\\b`, "g");
// Code spans, images and existing links: these parts of a line are left as they are.
const PROTECTED = /(`[^`]*`|!?\[[^\]]*\]\([^)\s]+\))/g;

/**
 * Links the first use of each term in a Markdown text. Code blocks, headings, code spans, images and
 * existing links are left alone. Pass skipHref to avoid linking a term to the page it sits on.
 */
export function linkTerms(markdown: string, options: { skipHref?: string } = {}): string {
  const linked = new Set<string>();
  let inFence = false;
  return markdown
    .split("\n")
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) {
        inFence = !inFence;
        return line;
      }
      if (inFence || /^\s*#/.test(line)) return line;
      // Odd indexes are the protected tokens, which are kept as they are.
      return line
        .split(PROTECTED)
        .map((part, i) =>
          i % 2 === 1
            ? part
            : part.replace(TERM_PATTERN, (term) => {
                const href = GUIDE_LINKS[term];
                if (linked.has(term) || href === options.skipHref) return term;
                linked.add(term);
                return `[${term}](${href})`;
              }),
        )
        .join("");
    })
    .join("\n");
}
