// Plans sell monthly credits. Every AI action spends credits, and AgenticSEO runs the AI, so the AI cost is included.
// Keep in sync with src/lib/credits.ts, content/_brief.md and docs/account/plans-and-billing.
import { CREDIT_COST, FREE_CREDITS_DAYS, PLAN_CREDITS, PLAN_PRICE, creditsBuy } from "@/lib/credits";

export type Plan = {
  id: "free" | "starter" | "pro";
  name: string;
  monthly: number;
  /** What the price is for, shown under the price. */
  unit: string;
  tagline: string;
  recommended?: boolean;
  credits: number;
  /** How long the credits last: Free has a 7-day window, paid plans renew monthly. */
  creditsPeriod: string;
  prompts: number;
  articles: number;
  features: string[];
  cta: string;
};

const buy = (n: number) => creditsBuy(n);

export const PLANS: Plan[] = [
  {
    id: "free",
    name: "Free",
    monthly: 0,
    unit: "forever",
    tagline: "Try it and see what ChatGPT and Gemini say about you.",
    credits: PLAN_CREDITS.free,
    creditsPeriod: `for ${FREE_CREDITS_DAYS} days`,
    prompts: buy(PLAN_CREDITS.free).prompts,
    articles: buy(PLAN_CREDITS.free).articles,
    features: ["Any number of sites", "ChatGPT and Gemini prompt checks", "QA gate on every article", "Publish to WordPress or by hand", "No card needed"],
    cta: "Join the waitlist",
  },
  {
    id: "starter",
    name: "Starter",
    monthly: PLAN_PRICE.starter,
    unit: "per month",
    tagline: "For one business or a few sites.",
    credits: PLAN_CREDITS.starter,
    creditsPeriod: "a month",
    prompts: buy(PLAN_CREDITS.starter).prompts,
    articles: buy(PLAN_CREDITS.starter).articles,
    features: ["Any number of sites", "Credits renew every month", "Everything in Free", "Weekly audits and daily Search Console trends"],
    cta: "Start Starter",
  },
  {
    id: "pro",
    name: "Pro",
    monthly: PLAN_PRICE.pro,
    unit: "per month",
    tagline: "For teams that publish every week.",
    recommended: true,
    credits: PLAN_CREDITS.pro,
    creditsPeriod: "a month",
    prompts: buy(PLAN_CREDITS.pro).prompts,
    articles: buy(PLAN_CREDITS.pro).articles,
    features: ["Any number of sites", "Twice the credits of Starter", "Everything in Starter", "Room for weekly articles on several sites"],
    cta: "Start Pro",
  },
];

/** The words for what credits buy, shown next to the plans. */
export const CREDIT_RULES = [
  { label: "Check one prompt in ChatGPT and Gemini", cost: CREDIT_COST.promptCheck },
  { label: "Write one new article (brief, draft, QA and rewrites)", cost: CREDIT_COST.article },
  { label: "AI review of one existing article on your site", cost: CREDIT_COST.articleReview },
  { label: "Revise a draft with review notes", cost: 0 },
  { label: "Keyword research", cost: 0 },
  { label: "Site audit", cost: 0 },
  { label: "Search Console daily pull", cost: 0 },
];

export type MarketRow = { tool: string; type: string; entry: string; tracks: boolean; writes: boolean; publishes: boolean; aiCost: string; slug?: string };

/** Public prices checked October 2026 (see docs/market-research-2026-10.md). */
export const MARKET: MarketRow[] = [
  { tool: "AgenticSEO", type: "Tracking + agents that write, QA and publish", entry: "$0, then $49",tracks: true, writes: true, publishes: true, aiCost: "Included" },
  { tool: "Otterly.AI", type: "Tracker + GEO audit", entry: "$29 (more engines are add-ons)", tracks: true, writes: false, publishes: false, aiCost: "Included", slug: "otterly" },
  { tool: "HubSpot AEO", type: "Tracker", entry: "$50", tracks: true, writes: false, publishes: false, aiCost: "Included" },
  { tool: "Writesonic", type: "GEO tracking + writer", entry: "Check vendor site", tracks: true, writes: true, publishes: true, aiCost: "Credits", slug: "writesonic" },
  { tool: "Wellows", type: "Tracking + drafts", entry: "$97", tracks: true, writes: true, publishes: false, aiCost: "Generation limits", slug: "wellows" },
  { tool: "Semrush AI Toolkit", type: "Tracker", entry: "$99 (25 prompts)", tracks: true, writes: false, publishes: false, aiCost: "Included", slug: "semrush-ai-toolkit" },
  { tool: "AthenaHQ", type: "Tracker + optimization agent", entry: "$295", tracks: true, writes: true, publishes: false, aiCost: "Included", slug: "athenahq" },
  { tool: "Scrunch", type: "Tracker + AI-friendly site copy", entry: "$300", tracks: true, writes: false, publishes: false, aiCost: "Included", slug: "scrunch" },
  { tool: "Profound", type: "Tracking + enterprise agents", entry: "Not public", tracks: true, writes: true, publishes: true, aiCost: "Included", slug: "profound" },
  { tool: "FirstIndex", type: "Done-for-you AI visibility + SEO", entry: "$2,000 a month (3-month start)", tracks: true, writes: true, publishes: true, aiCost: "Not stated", slug: "firstindex" },
  { tool: "Manicule", type: "Agency + AI visibility software", entry: "Free until Feb 1, 2027", tracks: true, writes: true, publishes: false, aiCost: "Not stated", slug: "manicule" },
];

export const PRICING_FAQ = [
  { q: "Do I need my own AI key?", a: "No. AgenticSEO runs the AI for you. The AI checks and article writing are paid for with your credits, so there is no key to set up and no separate AI bill." },
  { q: "What is a credit?", a: `A credit is what an action costs. Checking one prompt in ChatGPT and Gemini costs ${CREDIT_COST.promptCheck} credit. Writing one new article costs ${CREDIT_COST.article} credits. Keyword research, site audits, Search Console pulls and revising a draft with review notes are free.` },
  { q: "How many credits do I get?", a: `Free gives ${PLAN_CREDITS.free} credits to use within ${FREE_CREDITS_DAYS} days of sign-up. Starter ($${PLAN_PRICE.starter}) gives ${PLAN_CREDITS.starter} credits a month. Pro ($${PLAN_PRICE.pro}) gives ${PLAN_CREDITS.pro} credits a month. The credits are shared by all of your sites.` },
  { q: "What happens when I run out of credits?", a: "Work that needs credits waits, and you see a message with the options. Your articles and data stay visible. Credits come back on the next monthly renewal, or you can switch to a bigger plan." },
  { q: "Do unused credits roll over?", a: "No. Each month your balance is set to your plan's credits. Use them or lose them. On Free, the 50 credits last 7 days from sign-up. After that, choose a plan to keep going." },
  { q: "What if an article fails?", a: `If the writer stops before saving a draft, the ${CREDIT_COST.article} credits go back to your balance.` },
  { q: "Can I cancel any time?", a: "Yes. Plans renew monthly and you can cancel any time. The first payment has a 14-day money-back period. See the refunds policy." },
  { q: "Do you guarantee that ChatGPT will cite me?", a: "No. No one can guarantee AI answers. We measure your mention rate every week and ship the pages most likely to raise it, so you can see the trend." },
];
