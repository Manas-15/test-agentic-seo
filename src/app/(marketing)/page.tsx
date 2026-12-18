import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { CheckIcon, ArrowUpRight, SparklesIcon } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { JsonLd, faqLd, softwareLd } from "@/components/marketing/json-ld";
import { Reveal } from "@/components/marketing/reveal";
import { CtaCard } from "@/components/marketing/blog-ui";
import { AgentSetup } from "@/components/marketing/agent-setup";
import { MARKETING_URL } from "@/lib/company";
import { formatDate, pillarBySlug } from "@/lib/content";
import { loadPosts } from "@/lib/blog/store";
import { PLANS } from "@/lib/pricing";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: { absolute: "AgenticSEO: get cited in ChatGPT, Gemini and Google" },
  description:
    "AI agents check whether ChatGPT and Gemini name your brand, find the prompts you lose to competitors, then write and QA the pages that close the gap, ready for you to publish. Every week.",
  alternates: { canonical: "/" },
};

// Each claim on this page must match a feature in the app (see README). Do not add numbers we cannot prove.
const PROBLEMS = [
  {
    title: "Buyers ask AI first",
    text: "People type “best payroll app for a 20-person team” into ChatGPT and Gemini. The answer names 3 to 5 brands. If you are not one of them, you are not on the shortlist.",
  },
  {
    title: "Trackers only show the gap",
    text: "Most AI visibility tools give you a dashboard and a to-do list. Someone on your team still has to write, check and publish the pages.",
  },
  {
    title: "Content tools only add volume",
    text: "Mass-made AI articles with invented claims do not get cited. AI answers quote pages that are specific, accurate and easy to read.",
  },
];

const LOOP = [
  { n: 1, title: "Find the prompts", text: "Lists the questions your buyers type into ChatGPT and Gemini, with demand from Google volume and Search Console impressions." },
  { n: 2, title: "Ask the AI", text: "Asks ChatGPT (with web search) and Gemini (with Google Search) each prompt. Records who is named, who is cited and your share against competitors." },
  { n: 3, title: "Turn gaps into tickets", text: "Every prompt you lose becomes a ticket with a brief. Google keyword gaps from Search Console and DataForSEO join the same queue." },
  { n: 4, title: "Write citable pages", text: "The writer makes a clear answer-first page: TL;DR, direct answers, your approved product facts, images and a CTA." },
  { n: 5, title: "Strict QA gate", text: "Reading level, SEO checks, brand voice and every claim against your approved facts. Fail means rewrite. No AI slop goes live." },
  { n: 6, title: "Publish", text: "You download each QA-approved page and publish it on your own site, then add the live link." },
  { n: 7, title: "Distribute", text: "Writes X threads and posts in your voice, so the page gets mentions outside your own site." },
  { n: 8, title: "Measure and repeat", text: "Next week the agents ask the AI again, check Google rankings and conversions, and open tickets for what still loses." },
];

const COMPARE = [
  { label: "Checks if ChatGPT and Gemini name or cite you", trackers: true, writers: false, us: true },
  { label: "Shows competitor share for each prompt", trackers: true, writers: false, us: true },
  { label: "Joins AI answers with Google Search Console data", trackers: false, writers: false, us: true },
  { label: "Writes the page that closes the gap", trackers: false, writers: true, us: true },
  { label: "Checks every claim against your approved facts", trackers: false, writers: false, us: true },
  { label: "Prepares QA-approved pages for you to publish", trackers: false, writers: true, us: true },
  { label: "Ranks work by pages that bring customers", trackers: false, writers: false, us: true },
];

const AUDIENCES = [
  {
    who: "Solopreneurs",
    pain: "You have no time to write, and no budget for an agency.",
    gets: [
      "The full loop runs every week without you",
      "The AI is included, with no key to set up",
      "Free data sources: Search Console, Google Autocomplete, built-in screenshots",
      "Approve each page first, then publish it yourself",
    ],
  },
  {
    who: "Marketing teams",
    pain: "Leadership asks: “Why does ChatGPT recommend our competitor?”",
    gets: [
      "Share of AI answers against your named competitors, per prompt",
      "Brand safety: approved facts, prohibited claims, banned phrases",
      "Review queue for pages before they go live",
      "Daily Search Console trends and weekly audits in one place",
    ],
  },
  {
    who: "SaaS builders",
    pain: "Buyers ask AI for “best tool for X” and “alternatives to Y”.",
    gets: [
      "Tracks the “best” and “alternatives” prompts in your category",
      "Writes comparison and use-case pages from your product facts",
      "Conversion data from PostHog or GA4 decides what to write next",
    ],
  },
];

const FAQ = [
  {
    q: "Which AI assistants do you check?",
    a: "ChatGPT with web search and Gemini with Google Search grounding. Google rankings come from Search Console and, if you add a key, DataForSEO.",
  },
  {
    q: "Can you guarantee that ChatGPT will cite me?",
    a: "No one can. AI answers change by user, place and day. We measure your share every week and keep shipping the pages that are most likely to win it, so you can see the trend.",
  },
  {
    q: "Will it publish AI slop under my name?",
    a: "Not if the QA gate can stop it. Every page is checked for reading level, banned phrases and claims that are not in your approved facts. A page that fails is rewritten or sent to a human.",
  },
  {
    q: "What do I need to start?",
    a: "Your website and an AI model key (Claude, OpenAI, Gemini or any OpenAI-compatible API). To check AI answers, add an OpenAI key, a Gemini key, or both. Other connections are optional.",
  },
];

/** A small label stuck to the hero, like a sticker. Hidden on phones so it never covers the headline. */
function HeroSticker({ children, className, dot }: { children: React.ReactNode; className?: string; dot: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none absolute z-10 hidden items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-gray-800 shadow-lg shadow-gray-900/5 dark:shadow-black/40 md:flex",
        className,
      )}
    >
      <span className={cn("size-2 rounded-full", dot)} />
      {children}
    </div>
  );
}

/** Product mockup built from real markup (not a screenshot). Example data, labelled as such. */
function ProductMockup() {
  const prompts = [
    { text: "best payroll software for a 20-person team", rate: 72, cited: 3 },
    { text: "payroll alternatives to Gusto", rate: 40, cited: 1 },
    { text: "how do I run payroll in Canada", rate: 18, cited: 0 },
  ];
  return (
    <div className="rounded-3xl bg-brand-50 p-5 sm:p-8 lg:p-12 dark:bg-transparent dark:p-0">
    <div className="relative">
      <div className="absolute -bottom-4 -left-4 z-10 hidden rounded-full border border-brand-200 bg-white px-3 py-1.5 text-xs font-medium text-brand-800 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/10! dark:font-normal dark:text-zinc-200! dark:shadow-none md:block">
        Mention rate 72% <span className="font-normal text-brand-600 dark:text-zinc-400">· 5 runs</span>
      </div>
      <div className="absolute -right-4 -top-4 z-10 hidden rounded-full border border-brand-200 bg-white px-3 py-1.5 text-xs font-medium text-brand-800 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/10! dark:font-normal dark:text-zinc-200! dark:shadow-none md:block">
        Ticket #48 created
      </div>
      <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl shadow-brand-900/10 dark:border-white/10 dark:bg-zinc-900! dark:shadow-brand-900/30">
        <div className="flex items-center gap-1.5 border-b border-zinc-200 dark:border-white/10 px-4 py-3">
          <span className="size-2.5 rounded-full bg-zinc-300 dark:bg-zinc-600" />
          <span className="size-2.5 rounded-full bg-zinc-300 dark:bg-zinc-600" />
          <span className="size-2.5 rounded-full bg-zinc-300 dark:bg-zinc-600" />
          <span className="ml-3 text-xs text-zinc-500">AI visibility · Example data</span>
        </div>
        <div className="grid gap-px bg-zinc-200 dark:bg-white/5 md:grid-cols-[1.4fr_1fr]">
          <div className="bg-white dark:bg-zinc-900! p-5">
            <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Prompts this week</div>
            <ul className="mt-4 space-y-4">
              {prompts.map((p) => (
                <li key={p.text}>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="truncate text-zinc-800 dark:text-zinc-200">{p.text}</span>
                    <span className="tabular-nums text-zinc-700 dark:text-zinc-300">{p.rate}%</span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-white/10">
                    <div className="h-full rounded-full bg-brand-500" style={{ width: `${p.rate}%` }} />
                  </div>
                  <div className="mt-1 text-xs text-zinc-500">{p.cited} cited runs out of 5</div>
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-4 bg-white dark:bg-zinc-900! p-5">
            <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Open tickets</div>
            <div className="rounded-lg border border-zinc-200 bg-zinc-50 dark:border-white/10 dark:bg-zinc-950 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-500 dark:text-zinc-400">#48 · New article</span>
                <Badge className="bg-brand-500/15 text-brand-600 dark:bg-brand-500/20 dark:text-brand-200">In QA</Badge>
              </div>
              <div className="mt-2 text-sm text-zinc-900 dark:text-zinc-100">Payroll software for a 20-person team</div>
              <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                <span className="rounded bg-zinc-100 dark:bg-white/5 px-1.5 py-0.5">Reading grade 7</span>
                <span className="rounded bg-zinc-100 dark:bg-white/5 px-1.5 py-0.5">Facts checked</span>
                <span className="rounded bg-zinc-100 dark:bg-white/5 px-1.5 py-0.5">CTA present</span>
              </div>
            </div>
            <div className="rounded-lg border border-zinc-200 bg-zinc-50 dark:border-white/10 dark:bg-zinc-950 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-500 dark:text-zinc-400">#47 · Refresh</span>
                <Badge className="bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200">Published</Badge>
              </div>
              <div className="mt-2 text-sm text-zinc-900 dark:text-zinc-100">Gusto alternatives for small teams</div>
            </div>
          </div>
        </div>
      </div>
    </div>
    </div>
  );
}

export default async function Home() {
  const user = await getCurrentUser();
  const cta = user ? "/sites" : "/waitlist";
  const posts = (await loadPosts()).slice(0, 3);
  return (
    <main className="flex-1">
      <JsonLd data={[softwareLd(PLANS.map((p) => ({ name: p.name, price: p.monthly }))), faqLd(FAQ.map((f) => ({ q: f.q, a: f.a })))]} />

      {/* Hero: light */}
      <section className="relative overflow-hidden bg-[linear-gradient(180deg,#E4DEFF_0%,#F4F1FF_45%,#FFFFFF_100%)] dark:bg-linear-to-b dark:from-brand-900/60 dark:via-brand-900/15 dark:to-background">
        <div
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            backgroundImage: "linear-gradient(rgba(51,112,70,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(51,112,70,0.08) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
            maskImage: "radial-gradient(ellipse 70% 55% at 50% 20%, black 30%, transparent 100%)",
          }}
          aria-hidden
        />
        <div className="pointer-events-none absolute inset-x-0 -top-40 mx-auto h-[480px] max-w-3xl rounded-full bg-brand-300/40 blur-3xl dark:bg-brand-500/20" aria-hidden />
        <div className="relative mx-auto max-w-4xl px-4 pb-10 pt-20 text-center sm:pt-28">
          <HeroSticker className="-left-2 top-16 -rotate-6" dot="bg-emerald-500">Mention rate 72%</HeroSticker>
          <HeroSticker className="-right-2 top-20 rotate-3" dot="bg-brand-500">Ticket #48 created</HeroSticker>
          <HeroSticker className="-left-6 bottom-10 rotate-2" dot="bg-amber-400">Asked 5 times per prompt</HeroSticker>
          <HeroSticker className="-right-4 bottom-6 -rotate-3" dot="bg-sky-500">Cited in ChatGPT</HeroSticker>
          <Reveal>
            <Badge variant="outline" className="gap-1.5 rounded-full border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 dark:border-brand-800">
              <SparklesIcon className="size-3.5" aria-hidden /> For AI search and Google search
            </Badge>
          </Reveal>
          <Reveal delay={0.05}>
            <h1 className="mt-6 font-display text-[42px] font-semibold leading-[1.02] tracking-[-0.04em] text-gray-900 sm:text-[60px] lg:text-[68px]">
              Close the gaps where{" "}
              <span className="relative whitespace-nowrap text-brand-600 dark:text-brand-300">
                ChatGPT and Gemini
                <svg viewBox="0 0 300 12" className="absolute -bottom-2 left-0 h-3 w-full" preserveAspectRatio="none" aria-hidden>
                  <path d="M2 9C60 3 140 2 298 7" fill="none" stroke="#D9F85F" strokeWidth="6" strokeLinecap="round" />
                </svg>
              </span>{" "}
              skip you. Every week.
            </h1>
          </Reveal>
          <Reveal delay={0.1}>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-gray-600">
              AI agents find the prompts where AI names your competitors instead of you. Then they write and fact-check the pages that close the
              gap, and they measure again next week.
            </p>
          </Reveal>
          <Reveal delay={0.15}>
            <div className="mt-9 flex flex-wrap justify-center gap-3">
              <Button asChild size="lg" className="h-11 bg-brand-600 px-5 text-white hover:bg-brand-700 dark:bg-brand-300 dark:text-brand-900 dark:hover:bg-brand-200">
                <Link href={cta}>
                  {user ? "Go to your sites" : "Join the waitlist"} <ArrowUpRight className="size-4" aria-hidden />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-11 px-5">
                <a href="#how">See how it works</a>
              </Button>
            </div>
            <AgentSetup prompt={`Set up AgenticSEO for me. Fetch ${MARKETING_URL}/onboard.md and follow it.`} />
          </Reveal>
        </div>
      </section>

      {/* Proof: Search Console growth, animated */}
      <section className="bg-white">
        <div className="mx-auto max-w-5xl px-4 pb-16 pt-16">
          <Reveal>
            <h2 className="text-center font-display text-3xl font-semibold tracking-[-0.03em] text-gray-900">Results you can check in Google Search Console</h2>
            <p className="mx-auto mt-3 max-w-2xl text-center text-gray-600">Search Console shows the clicks and impressions your published pages get, so you can check the results yourself.</p>
          </Reveal>
          <Reveal delay={0.05}>
            <div className="mt-8 overflow-hidden rounded-2xl border border-gray-200 bg-white p-3 shadow-sm sm:p-5">
              <Image
                src="/search-console.gif"
                alt="Google Search Console performance chart: 141K total clicks and 22.5M total impressions, both rising steadily over time"
                width={1120}
                height={468}
                unoptimized
                className="h-auto w-full"
              />
            </div>
          </Reveal>
        </div>
      </section>

      {/* Product: light, dark in dark mode */}
      <section className="overflow-hidden border-t border-gray-200 bg-white text-zinc-900 dark:bg-zinc-950! dark:text-zinc-100">
        <div className="mx-auto max-w-5xl px-4 py-20">
          <Reveal>
            <h2 className="text-center font-display text-3xl font-semibold tracking-[-0.03em] text-gray-900 dark:text-zinc-100">Your weekly AI visibility report, with the fixes attached</h2>
            <p className="mx-auto mt-3 max-w-2xl text-center text-gray-600 dark:text-zinc-400">See which prompts name you, which name a competitor, and the tickets the agents open to close each gap.</p>
          </Reveal>
          <Reveal delay={0.05}>
            <div className="mt-10">
              <ProductMockup />
            </div>
          </Reveal>
        </div>
      </section>

      {/* Integrations: the real connections, as text (no logos) */}
      <section className="border-b border-gray-200 bg-white">
        <div className="mx-auto max-w-5xl px-4 py-10">
          <p className="text-center text-sm font-medium text-gray-500">Connects to the tools you already use</p>
          <ul className="mt-6 flex flex-wrap items-center justify-center gap-x-10 gap-y-4 font-display text-lg font-semibold tracking-tight text-gray-700">
            {["Google Search Console", "Google Analytics 4", "PostHog", "DataForSEO", ].map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </div>
      </section>

      {/* Problems */}
      <section className="bg-white">
        <div className="mx-auto grid max-w-5xl gap-6 px-4 py-16 md:grid-cols-3">
          {PROBLEMS.map((p, i) => (
            <Reveal key={p.title} delay={i * 0.05}>
              <h2 className="font-semibold text-gray-900">{p.title}</h2>
              <p className="mt-2 text-sm text-gray-600">{p.text}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Loop */}
      <section id="how" className="scroll-mt-20 border-y border-gray-200 bg-gray-50/70">
        <div className="mx-auto max-w-5xl px-4 py-20">
          <Reveal>
            <h2 className="font-display text-3xl font-semibold tracking-[-0.03em] text-gray-900">One weekly loop: measure, fix, publish, measure again</h2>
            <p className="mt-3 max-w-2xl text-gray-600">Trackers stop at step 2. Content tools start at step 4. The agents do all 8.</p>
          </Reveal>
          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {LOOP.map((s, i) => (
              <Reveal key={s.n} delay={(i % 4) * 0.05}>
                <div className="h-full rounded-xl border border-gray-200 bg-white p-5">
                  <div className="flex size-7 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">{s.n}</div>
                  <div className="mt-3 font-semibold text-gray-900">{s.title}</div>
                  <p className="mt-1.5 text-sm text-gray-600">{s.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Comparison */}
      <section className="bg-white">
        <div className="mx-auto max-w-5xl px-4 py-20">
          <Reveal>
            <h2 className="font-display text-3xl font-semibold tracking-[-0.03em] text-gray-900">Why not a tracker or an AI writer?</h2>
          </Reveal>
          <Reveal delay={0.05}>
            <div className="mt-8 overflow-x-auto rounded-xl border border-gray-200 bg-white">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="border-b border-gray-200 bg-gray-50 text-gray-600">
                  <tr>
                    <th className="px-4 py-3 font-medium"> </th>
                    <th className="px-4 py-3 text-center font-medium">AI visibility trackers</th>
                    <th className="px-4 py-3 text-center font-medium">AI SEO writers</th>
                    <th className="px-4 py-3 text-center font-semibold text-brand-700">AgenticSEO</th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARE.map((r) => (
                    <tr key={r.label} className="border-b border-gray-100 last:border-0">
                      <td className="px-4 py-3 text-gray-900">{r.label}</td>
                      <td className="px-4 py-3 text-center">
                        <Mark on={r.trackers} />
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Mark on={r.writers} />
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Mark on={r.us} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-gray-500">Typical features of each tool type. Some products in each group do more.</p>
          </Reveal>
        </div>
      </section>

      {/* Audiences: light, dark in dark mode */}
      <section className="bg-brand-50 text-zinc-900 dark:bg-zinc-950! dark:text-zinc-100">
        <div className="mx-auto max-w-5xl px-4 py-20">
          <Reveal>
            <h2 className="font-display text-3xl font-semibold tracking-[-0.03em]">Built for small teams that need results, not dashboards</h2>
          </Reveal>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {AUDIENCES.map((a, i) => (
              <Reveal key={a.who} delay={i * 0.06}>
                <div className="h-full rounded-xl border border-brand-200/60 bg-white dark:border-white/10 dark:bg-white/[0.03]! p-6">
                  <h3 className="font-semibold">{a.who}</h3>
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{a.pain}</p>
                  <ul className="mt-5 space-y-2.5 text-sm text-zinc-700 dark:text-zinc-200">
                    {a.gets.map((g) => (
                      <li key={g} className="flex gap-2">
                        <CheckIcon className="mt-0.5 size-4 shrink-0 text-brand-600 dark:text-brand-400" aria-hidden />
                        <span>{g}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Blog */}
      {posts.length > 0 && (
        <section className="border-t border-gray-200 bg-gray-50/70">
          <div className="mx-auto max-w-5xl px-4 py-20">
            <Reveal>
              <div className="flex items-end justify-between">
                <h2 className="font-display text-3xl font-semibold tracking-[-0.03em] text-gray-900">Learn how AI search picks brands</h2>
                <Link href="/blog" className="text-sm font-medium text-brand-700 hover:underline">
                  All articles →
                </Link>
              </div>
            </Reveal>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {posts.map((p, i) => (
                <Reveal key={p.slug} delay={i * 0.05}>
                  <Link href={`/blog/${p.slug}`} className="group block h-full rounded-xl border border-gray-200 bg-white p-5 transition-colors hover:border-brand-300">
                    <div className="text-xs font-semibold uppercase tracking-wide text-brand-600">{pillarBySlug(p.meta.pillar)?.name}</div>
                    <h3 className="mt-2 font-semibold text-gray-900 group-hover:text-brand-700">{p.meta.title}</h3>
                    <p className="mt-2 line-clamp-2 text-sm text-gray-600">{p.meta.description}</p>
                    <div className="mt-3 text-xs text-gray-500">
                      {formatDate(p.meta.date)} · {p.minutes} min read
                    </div>
                  </Link>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* FAQ */}
      <section className="bg-white">
        <div className="mx-auto max-w-3xl px-4 py-20">
          <Reveal>
            <h2 className="font-display text-3xl font-semibold tracking-[-0.03em] text-gray-900">Questions</h2>
          </Reveal>
          <Reveal delay={0.05}>
            <Accordion type="single" collapsible className="mt-6">
              {FAQ.map((f) => (
                <AccordionItem key={f.q} value={f.q}>
                  <AccordionTrigger className="text-left text-base">{f.q}</AccordionTrigger>
                  <AccordionContent className="text-gray-600">{f.a}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </Reveal>
        </div>
      </section>

      {/* Final CTA */}
      <section className="bg-white pb-20">
        <div className="mx-auto max-w-5xl px-4">
          <Reveal>
            <div className="relative overflow-hidden rounded-2xl bg-brand-600 px-6 py-14 text-center text-white">
              <div className="pointer-events-none absolute -left-10 -top-10 size-60 rounded-full bg-white/10 blur-2xl" aria-hidden />
              <h2 className="relative font-display text-3xl font-semibold tracking-[-0.03em]">Find out what ChatGPT says about you</h2>
              <p className="relative mx-auto mt-3 max-w-xl text-brand-100">
                Add your site, connect Search Console and an AI key. The first prompt check runs after your first research run.
              </p>
              <Button asChild size="lg" className="relative mt-7 h-11 bg-white px-5 text-brand-700 hover:bg-brand-50">
                <Link href={cta}>{user ? "Go to your sites" : "Start now"}</Link>
              </Button>
            </div>
          </Reveal>
          <div className="mt-8">
            <CtaCard title="Not ready? Read the guide." text="What GEO is, what gets cited, and how to measure it." href="/blog/what-is-generative-engine-optimization" label="Read the guide" />
          </div>
        </div>
      </section>
    </main>
  );
}

function Mark({ on }: { on: boolean }) {
  return on ? (
    <span className="font-semibold text-emerald-600" aria-label="Yes">
      ✓
    </span>
  ) : (
    <span className="text-gray-300" aria-label="No">
      –
    </span>
  );
}
