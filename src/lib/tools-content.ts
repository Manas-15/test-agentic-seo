import { BotIcon, CodeIcon, EyeIcon, FileTextIcon, FlaskConicalIcon, MessageCircleQuestionIcon, ScanSearchIcon, type LucideIcon } from "lucide-react";
import type { Faq } from "@/lib/content";

// Shared content for the free tools: the All free tools page, the How it works steps and the FAQ on each tool page.
// Keep the descriptions short. The same text appears in the Free tools menu.

export type ToolCategory = "check" | "build" | "test";

export const TOOL_CATEGORIES: Record<ToolCategory, { title: string; text: string }> = {
  check: { title: "Check your site", text: "See what AI tools can read on your site and how ready your pages are." },
  build: { title: "Build AI-ready files", text: "Make the files and markup that help AI tools understand your business." },
  test: { title: "Find and test the questions", text: "Learn what buyers ask AI tools, then check whether they name you." },
};

export type FreeTool = {
  href: string;
  title: string;
  short: string;
  description: string;
  category: ToolCategory;
  icon: LucideIcon;
  featured?: boolean;
  steps: { title: string; text: string }[];
  faq: Faq[];
};

export const FREE_TOOLS: FreeTool[] = [
  {
    href: "/tools/ai-crawler-check",
    title: "AI crawler checker",
    short: "See which AI bots can read your site",
    description: "See which AI crawlers your robots.txt allows and which it blocks.",
    category: "check",
    icon: BotIcon,
    featured: true,
    steps: [
      { title: "Enter your website", text: "Type your domain, such as example.com. No sign-up and no email." },
      { title: "We read your robots.txt", text: "The checker reads the public robots.txt file on your site and nothing else." },
      { title: "See each AI crawler", text: "Every major AI bot is marked allowed, partly blocked or blocked, with what it is used for." },
    ],
    faq: [
      { q: "What is robots.txt?", a: "robots.txt is a short text file at the root of your site. It tells crawlers which pages they may read. AI crawlers follow the same file." },
      { q: "Does blocking a crawler remove me from AI answers?", a: "Blocking a crawler stops that bot from reading your pages, so those pages cannot be used for answers from that tool. Allowing it does not guarantee a citation." },
      { q: "Does this tool change my site?", a: "No. It only reads your public robots.txt file. To change a rule, edit the file on your own server." },
      { q: "My site has no robots.txt. What happens?", a: "No crawler is blocked by rules, so the checker says so. Your host or firewall may still block bots, which a file check cannot see." },
    ],
  },
  {
    href: "/tools/ai-visibility-report",
    title: "AI visibility report",
    short: "See how ready your site is for AI search",
    description: "Check your crawler access, title, description, structured data and llms.txt in one report.",
    category: "check",
    icon: EyeIcon,
    featured: true,
    steps: [
      { title: "Enter your website", text: "Type your domain. The report reads only the public pages of the site you enter." },
      { title: "We run the checks", text: "We read your home page, robots.txt and llms.txt, then score the basics AI tools rely on." },
      { title: "Read your scores", text: "You get a readiness score out of 100 and a list of what to fix first." },
    ],
    faq: [
      { q: "What does the score measure?", a: "It measures the basics that help AI search tools read and understand your site: crawler access, a clear title and description, a single H1, structured data and an llms.txt file." },
      { q: "How many checks can I run?", a: "Each visitor gets a small number of free checks each day. Only a check that works counts toward the limit." },
      { q: "Is my data saved?", a: "The checker does not save your site data. It reads public pages to build the report you see on screen." },
      { q: "What is the full report?", a: "The full report adds a downloadable PDF with every check and a month-by-month plan. You can join the waitlist to get it." },
    ],
  },
  {
    href: "/tools/page-checker",
    title: "Page checker",
    short: "Score a page for AI citations",
    description: "Paste a page and check it against the rules AI tools and search engines use.",
    category: "check",
    icon: ScanSearchIcon,
    steps: [
      { title: "Paste the page", text: "Add the title, the keyword the page should answer, and the page text." },
      { title: "We run the code checks", text: "The checker tests answer-first openings, reading level, keyword placement, links and calls to action." },
      { title: "Fix in order", text: "Each failed check says why it matters and what to change, so you know what to do first." },
    ],
    faq: [
      { q: "Does the checker use AI?", a: "No. It runs fixed code checks on the text you paste, so the result is the same each time you run it." },
      { q: "Is the page text saved?", a: "No. The text is checked when you submit it and is not stored." },
      { q: "How long can the text be?", a: "Up to about 40,000 characters, which covers a long article." },
      { q: "What does a good score look like?", a: "Aim to pass the checks that matter for the query first: a direct answer near the top, a clear structure and specific facts. A perfect score is not the goal." },
    ],
  },
  {
    href: "/tools/llms-txt",
    title: "llms.txt generator",
    short: "Guide AI models to your best pages",
    description: "Build a plain Markdown map of your key pages for AI tools.",
    category: "build",
    icon: FileTextIcon,
    steps: [
      { title: "Add your details", text: "Enter your name or company, a one-line summary and the pages you most want AI tools to read." },
      { title: "We build the file", text: "The generator builds a Markdown file in your browser, with a section for each group of pages." },
      { title: "Copy and publish", text: "Copy the file and place it at the root of your domain, at yourdomain.com/llms.txt." },
    ],
    faq: [
      { q: "What is an llms.txt file?", a: "It is a short Markdown file that lists your most important pages with a note on each. It helps AI tools find the pages worth reading." },
      { q: "Where do I put it?", a: "Upload it to the root of your domain, so it can be reached at yourdomain.com/llms.txt." },
      { q: "Does llms.txt guarantee citations?", a: "No. It is a helpful map, not a ranking signal. Good pages and clear answers matter more." },
      { q: "Is anything saved?", a: "No. The file is built in your browser and nothing is stored on our side." },
    ],
  },
  {
    href: "/tools/schema",
    title: "Schema markup generator",
    short: "Structured data, ready to paste",
    description: "Create FAQ, article and organization markup, ready to paste.",
    category: "build",
    icon: CodeIcon,
    steps: [
      { title: "Pick a type", text: "Choose FAQ, article or organization, depending on the page you are marking up." },
      { title: "Fill in the fields", text: "Enter the questions and answers, the headline and the company details. The markup updates as you type." },
      { title: "Copy and check", text: "Paste the JSON-LD into your page, then test it with Google's Rich Results Test." },
    ],
    faq: [
      { q: "What is schema markup?", a: "It is JSON-LD code that states what a page is about, such as a list of questions, an article or a company. Search engines and AI tools can read it." },
      { q: "Where does the code go?", a: "The generated block already includes the script tag. Paste the whole block into the head of the page you are marking up." },
      { q: "Will this make my page rank higher?", a: "Markup helps machines understand the page. It does not guarantee rich results or a higher position." },
      { q: "Is the markup saved?", a: "No. The code is generated in your browser and nothing is stored." },
    ],
  },
  {
    href: "/tools/buyer-questions",
    title: "Buyer question finder",
    short: "What buyers ask AI about you",
    description: "Turn your product into the questions buyers ask AI tools.",
    category: "test",
    icon: MessageCircleQuestionIcon,
    featured: true,
    steps: [
      { title: "Describe what you sell", text: "Write a sentence or two about your product, who buys it and the problem it solves." },
      { title: "Get eight questions", text: "The finder writes eight questions buyers type into ChatGPT, Gemini and Google." },
      { title: "Test them", text: "Ask those questions in an AI tool and note whether it names your business." },
    ],
    faq: [
      { q: "Why these questions?", a: "They are written the way a buyer would type them, such as best tool for a task or alternatives to a competitor. Those are the answers AI tools give." },
      { q: "Do I need an account?", a: "No. The finder is free and nothing is saved." },
      { q: "How do I use the questions?", a: "Put each question into the AI tools your buyers use, then record whether your business is named. The test kit gives you a log for that." },
      { q: "Can I add my own questions?", a: "Yes. Any question your buyers ask belongs on the list. Use the test kit to track them over four weeks." },
    ],
  },
  {
    href: "/tools/test-kit",
    title: "AI visibility test kit",
    short: "Prompts to test your brand yourself",
    description: "A four-week log to check whether ChatGPT and Google AI recommend you.",
    category: "test",
    icon: FlaskConicalIcon,
    steps: [
      { title: "Enter five questions", text: "Add five buyer questions for your business, or use the ones from the buyer question finder." },
      { title: "Ask each week", text: "Run the same questions in ChatGPT and Google's AI once a week for four weeks." },
      { title: "Download the log", text: "Record whether your brand is named, then download the log as a CSV to track changes over time." },
    ],
    faq: [
      { q: "Why four weeks?", a: "AI answers change from week to week. Four weeks of the same questions shows a pattern rather than one random answer." },
      { q: "What should I record?", a: "Whether your business is named, where it appears in the answer, and which competitors are named with it." },
      { q: "Is my log saved?", a: "No. The log is kept in your browser. Download the CSV to keep a copy." },
      { q: "Do the results mean my rankings?", a: "No. This test shows what AI tools say in answers. It is not a search ranking report." },
    ],
  },
];

export const FREE_TOOLS_BY_HREF = Object.fromEntries(FREE_TOOLS.map((t) => [t.href, t]));
