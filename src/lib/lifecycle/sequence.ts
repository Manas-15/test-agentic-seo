import "server-only";
import { PLAN_LIMITS } from "@/lib/plans";
import { CREDIT_COST, FREE_CREDITS_DAYS, PLAN_CREDITS, PLAN_PRICE } from "@/lib/credits";

// The onboarding sequence: a welcome email on sign-up, then one tips email on each of days 1 to 7.
// Facts come only from the approved product facts (content/_brief.md), the plan limits in plans.ts and
// the docs in content/docs/app. Links are app paths (starting with "/"); the sender makes them absolute.
// Do not add a price, customer, testimonial, statistic or feature here that is not in those sources.

export type LifecycleKind = "transactional" | "tips";

export type TodoItem = { text: string; href?: string; linkLabel?: string };

export type LifecycleEmail = {
  /** Stored in email_sends.step. Never change a key once emails have gone out. */
  key: string;
  /** Days after sign-up. 0 is the welcome email. */
  day: number;
  kind: LifecycleKind;
  subject: string;
  preheader: string;
  heading: string;
  /** Plain paragraphs. Each one is one short block. */
  body: string[];
  /** Optional numbered how-to, shown under the body. */
  howTo?: { title: string; steps: string[] };
  /** The to-do list for the reader's next session. */
  todo: TodoItem[];
  cta: { label: string; href: string };
};

const free = PLAN_LIMITS.free;
const freeCredits = PLAN_CREDITS.free;

export const SEQUENCE: LifecycleEmail[] = [
  {
    key: "welcome",
    day: 0,
    kind: "transactional",
    subject: "Welcome to AgenticSEO",
    preheader: "Four steps to get your first site working.",
    heading: "Welcome to AgenticSEO",
    body: [
      "Thanks for creating an account. AgenticSEO works for each of your sites. It tracks the questions buyers type into ChatGPT and Gemini, finds the gaps in your content, and has agents write and check the articles that fill them.",
      `The Free plan includes ${freeCredits} credits to spend within ${FREE_CREDITS_DAYS} days. A prompt check costs ${CREDIT_COST.promptCheck} credit and a new article costs ${CREDIT_COST.article}. On Free you publish articles yourself.`,
    ],
    todo: [
      { text: "Add your business profile: what the business does, who it is for, and its products.", href: "/docs/app/settings", linkLabel: "Read the Settings guide" },
      { text: "Add the prompts your buyers type into ChatGPT and Gemini.", href: "/docs/app/insights", linkLabel: "Read the AI answers guide" },
      { text: "Check the AI answers and see whether they name your business." },
      { text: "Write your first article from a ticket.", href: "/docs/app/ticket-board", linkLabel: "Read the ticket board guide" },
    ],
    cta: { label: "Go to your sites", href: "/sites" },
  },
  {
    key: "tip-1",
    day: 1,
    kind: "tips",
    subject: "Write prompts the way a buyer types them",
    preheader: "Better prompts give you better answers to track.",
    heading: "Write prompts the way a buyer types them",
    body: [
      "A prompt is a question a buyer might ask an AI assistant. Write it the way a buyer would type it, with the detail they would give. Example: “What is the best payroll software for a 20-person company?”",
      "Short prompts like “payroll software” are harder to act on. They rarely show what a buyer needs.",
    ],
    howTo: {
      title: "Add a prompt",
      steps: [
        "Open your site and go to AI answers.",
        "Click + Add a prompt.",
        "Type the question and save it.",
        `Free tracks up to ${free.prompts} prompts. Each prompt check costs ${CREDIT_COST.promptCheck} credit.`,
      ],
    },
    todo: [
      { text: "Add three prompts that a buyer of your product would ask." },
      { text: "Remove any prompt that does not match what you sell." },
    ],
    cta: { label: "Open AI answers", href: "/docs/app/insights" },
  },
  {
    key: "tip-2",
    day: 2,
    kind: "tips",
    subject: "Read the mention rate, not one answer",
    preheader: "One AI answer can be different from the next.",
    heading: "Read the mention rate, not one answer",
    body: [
      "AI answers change almost every time they are asked. So AgenticSEO asks each prompt several times and shows the mention rate: the share of runs that name your business or link to your site.",
      "A prompt counts as visible at 50% or more. Any lower number is a gap you can work on.",
    ],
    howTo: {
      title: "Read a prompt",
      steps: [
        "Open AI answers and find a checked prompt.",
        "Read the ChatGPT and Gemini columns: the share of runs and the number of runs.",
        "Hover over a result to read the latest answer.",
        "Look at Your content to see which of your pages answers the prompt.",
      ],
    },
    todo: [
      { text: "Pick your oldest checked prompt and read its mention rate." },
      { text: "Check whether a page of yours answers it. If none does, note it for a ticket." },
    ],
    cta: { label: "Read the AI answers guide", href: "/docs/app/insights" },
  },
  {
    key: "tip-3",
    day: 3,
    kind: "tips",
    subject: "Give the writer your product facts",
    preheader: "The writer and the QA gate both check against them.",
    heading: "Give the writer your product facts",
    body: [
      "The writer only knows what you tell it. The QA gate checks every draft against your product facts. A product claim that is not in that list fails QA.",
      "So list the approved pricing, features and platforms in the business profile before the first articles are written.",
    ],
    howTo: {
      title: "Fill in the business profile",
      steps: [
        "Open Settings for your site.",
        "Under Business profile, fill in what the business does, the audience and the products.",
        "Add the product facts: approved pricing, features and platforms.",
        "Add any prohibited claims and banned phrases, then save.",
      ],
    },
    todo: [
      { text: "Write down the features you can claim, in plain sentences." },
      { text: "Add the prohibited claims: anything you cannot promise." },
    ],
    cta: { label: "Read the Settings guide", href: "/docs/app/settings" },
  },
  {
    key: "tip-4",
    day: 4,
    kind: "tips",
    subject: "Turn a gap into a ticket",
    preheader: "A ticket tells the writer what to write.",
    heading: "Turn a gap into a ticket",
    body: [
      "A gap is a prompt where your business is not named, or a page that does not answer it. A ticket turns that gap into a job for the writer.",
      "Tickets have a type. New content is a new article. Refresh is an update to a page you already have. Each ticket moves across the board from To do to Published.",
    ],
    howTo: {
      title: "Create a ticket from a gap",
      steps: [
        "Open AI answers and find a prompt that is not visible.",
        "Click Create ticket on that row.",
        "Open the ticket on the board and read the brief.",
        "It waits in To do. The writer picks up at most one ticket a day.",
      ],
    },
    todo: [
      { text: "Create one ticket from a prompt that is not visible yet." },
      { text: "Read its brief and check that the target page makes sense." },
    ],
    cta: { label: "Read the ticket board guide", href: "/docs/app/ticket-board" },
  },
  {
    key: "tip-5",
    day: 5,
    kind: "tips",
    subject: "Check a draft before you publish it",
    preheader: "Drafts that pass QA wait for you on the board.",
    heading: "Check a draft before you publish it",
    body: [
      "Every draft goes through the QA gate. It runs code checks, such as reading level, banned phrases, the TL;DR, images and the call to action. Then an AI editor reviews intent, voice and accuracy against your product facts.",
      "A draft that fails is rewritten. If it still fails after the retries, the ticket is marked Needs human, and you read the QA notes.",
    ],
    howTo: {
      title: "Review a draft",
      steps: [
        "Open the ticket board and find a ticket in Ready.",
        "Open the QA report: each check shows whether it passed or failed, with a suggested fix.",
        "Read the article against your product facts.",
        `On Free, publish the article yourself. A new article costs ${CREDIT_COST.article} credits, and your ${freeCredits} free credits (valid for ${FREE_CREDITS_DAYS} days) cover ${Math.floor(freeCredits / CREDIT_COST.article)} of them.`,
      ],
    },
    todo: [
      { text: "Open a draft in Ready and read its QA notes." },
      { text: "Check one product claim in it against your product facts." },
    ],
    cta: { label: "Read the ticket board guide", href: "/docs/app/ticket-board" },
  },
  {
    key: "tip-6",
    day: 6,
    kind: "tips",
    subject: "Connect Search Console for real search numbers",
    preheader: "See clicks and rankings next to the AI answers.",
    heading: "Connect Search Console for real search numbers",
    body: [
      "Search Console shows the searches that bring people to your pages on Google: clicks, impressions, click-through rate and average position.",
      "Pages in positions 11 to 30 are close to the first page, and a refresh often helps them move up. Pages with many impressions and a low click-through rate may need a better title.",
    ],
    howTo: {
      title: "Connect Search Console",
      steps: [
        "In Google Cloud, create a service account and download its JSON key. Turn on the Google Search Console API in that project.",
        "In Search Console, add the service account email under Settings > Users and permissions, with Restricted permission.",
        "In AgenticSEO, open Settings for your site and paste the JSON key under Search Console.",
        "The first daily pull runs within a day. Then open Google results.",
      ],
    },
    todo: [
      { text: "Connect Search Console for your site." },
      { text: "Open Google results and find one page in positions 11 to 30." },
    ],
    cta: { label: "Read the Search Console guide", href: "/docs/connections/search-console" },
  },
  {
    key: "tip-7",
    day: 7,
    kind: "tips",
    subject: "Your first week, and what each plan includes",
    preheader: "A quick look at Free, Starter and Pro.",
    heading: "Your first week, and what each plan includes",
    body: [
      "You have now set up the main parts: prompts, the business profile, tickets, the QA gate and search data. The next step is to keep the loop running every week.",
      `Free includes ${freeCredits} credits for ${FREE_CREDITS_DAYS} days. Every plan can publish to WordPress or by hand.`,
      `Starter is $${PLAN_PRICE.starter} a month with ${PLAN_CREDITS.starter} credits. Pro is $${PLAN_PRICE.pro} a month with ${PLAN_CREDITS.pro} credits. Both allow any number of sites, and credits renew every month. The first payment has a 14-day money-back period.`,
    ],
    todo: [
      { text: "Pick the one step from this week you have not finished, and do it today." },
      { text: "If you need more prompts, compare the plans." },
    ],
    cta: { label: "Compare plans", href: "/pricing" },
  },
];

export function stepByKey(key: string): LifecycleEmail | undefined {
  return SEQUENCE.find((e) => e.key === key);
}
