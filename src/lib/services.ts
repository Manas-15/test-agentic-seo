// Services page content: what AgenticSEO does, and the teams we work with.
// Keep claims in line with content/_brief.md. Do not add customer logos, testimonials or result numbers without approval.

/** Booking link for the Book button. Set NEXT_PUBLIC_BOOKING_URL (for example a Calendly link). Empty means the button goes to support. */
export const BOOKING_URL = process.env.NEXT_PUBLIC_BOOKING_URL || "";

export const SERVICES: { title: string; text: string }[] = [
  {
    title: "AI visibility tracking",
    text: "We list the prompts buyers type into ChatGPT and Gemini, run each one several times, and show how often your site is named or cited. Gaps become tickets.",
  },
  {
    title: "Keyword research and briefs",
    text: "Each week we score new opportunities from your Search Console data and free keyword sources, then write a brief for each one you approve.",
  },
  {
    title: "Article writing with a QA gate",
    text: "Articles are written answer-first from the brief. A QA gate checks readability, structure, links and claims against your approved product facts before a draft can go live.",
  },
  {
    title: "Publishing",
    text: "Only QA-passed drafts are published, to WordPress, Ghost, Webflow, Shopify, a GitHub site, a webhook or by hand. You choose live or draft, and auto-publish can be turned off.",
  },
  {
    title: "Weekly site audits",
    text: "Each week we compare the last 28 days with the 28 days before. Drops, page-2 rankings, low click-through and new queries become improvement tickets.",
  },
  {
    title: "Search and conversion tracking",
    text: "Daily clicks, impressions, CTR and position from Search Console, plus conversions from PostHog or Google Analytics 4, so the best-converting pages come first.",
  }
];

export type TeamCard = {
  name: string;
  href: string;
  /** Logo file in public/clients/. */
  logo: string;
  /** Circle progress values, 0 to 100. PLACEHOLDER random values: not measured. Replace with real figures before publishing. */
  before: number;
  now: number;
};

export const TEAMS: TeamCard[] = [
  { name: "1ai.tools", href: "https://www.1ai.tools/", logo: "/clients/1ai.png", before: 45, now: 69 },
  { name: "WakeUpSales", href: "https://www.wakeupsales.com/", logo: "/clients/wakeupsales.png", before: 21, now: 59 },
  { name: "CRMLeaf", href: "https://www.crmleaf.app/", logo: "/clients/crmleaf.png", before: 33, now: 78 },
  { name: "OConstruction", href: "https://www.oconstruction.io/", logo: "/clients/oconstruction.png", before: 55, now: 88 },
  { name: "DashboardGPT", href: "https://www.dashboardgpt.org/", logo: "/clients/dashboardgpt.png", before: 23, now: 95 },
  { name: "IndPayroll", href: "https://www.indpayroll.com/", logo: "/clients/indpayroll.png", before: 28, now: 75 },
  { name: "MyPF Software", href: "https://www.mypfsoftware.com/", logo: "/clients/mypfsoftware.png", before: 53, now: 79 },
  { name: "OneSolarCRM", href: "https://www.onesolarcrm.com/", logo: "/clients/onesolarcrm.svg", before: 45, now: 71 },
];
