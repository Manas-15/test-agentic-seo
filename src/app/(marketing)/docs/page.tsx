import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { DOC_ICONS } from "@/components/marketing/docs-icons";
import { DocsSearch } from "@/components/marketing/docs-search";
import { DOC_SECTIONS, docSearchEntries, getDocs } from "@/lib/content";

export const metadata: Metadata = {
  title: "Documentation",
  description: "Step-by-step guides for AgenticSEO: set up your site, check how ChatGPT and Gemini talk about your business, and publish reviewed articles.",
  alternates: { canonical: "/docs" },
};

/** Guides linked under "Popular" in the hero: [section, slug]. */
const POPULAR: [string, string][] = [
  ["get-started", "quickstart"],
  ["get-started", "how-it-works"],
  ["ai-visibility", "mention-rate"],
  ["pipeline", "publishing"],
  ["account", "plans-and-billing"],
];

export default function DocsHome() {
  const docs = getDocs();
  const popular = POPULAR.map(([s, slug]) => docs.find((d) => d.section === s && d.slug === slug)).filter((d) => d !== undefined);
  const topics = DOC_SECTIONS.map((s) => ({ ...s, guides: docs.filter((d) => d.section === s.slug) })).filter((s) => s.guides.length);
  return (
    <main>
      <section className="border-b border-gray-200 bg-linear-to-b from-brand-50 to-white dark:border-border dark:from-brand-900/20 dark:to-background">
        <div className="mx-auto max-w-3xl px-4 pb-14 pt-16 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700 dark:text-brand-300">Docs</p>
          <h1 className="mt-3 font-display text-4xl font-semibold tracking-[-0.03em] text-gray-900 md:text-5xl dark:text-foreground">How to use AgenticSEO</h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg leading-relaxed text-gray-600 dark:text-muted-foreground">
            Step-by-step guides for every part of AgenticSEO: your first site, the AI checks, articles, publishing and billing. Search them, or browse by topic below.
          </p>
          <DocsSearch entries={docSearchEntries()} className="mx-auto mt-8 max-w-xl" placeholder="Search the docs: how do I publish an article?" />
          <p className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-sm text-gray-600">
            <span className="text-gray-500">Popular:</span>
            {popular.map((d) => (
              <Link key={d.href} href={d.href} className="hover:text-brand-700 hover:underline">
                {d.meta.title}
              </Link>
            ))}
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-gray-900 dark:text-foreground">Browse by topic</h2>
        <p className="mt-1 text-gray-600">
          {topics.length} topics · {docs.length} guides
        </p>
        <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {topics.map((t) => {
            const Icon = DOC_ICONS[t.icon];
            return (
              // The whole card links to the topic: the title link's after: layer covers it, and guide links sit above that layer.
              <div key={t.slug} className="group relative flex flex-col rounded-2xl border border-gray-200 bg-white p-6 transition-colors hover:border-brand-300 dark:border-border dark:bg-card">
                <div className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <Link href={`/docs/${t.slug}`} className="text-lg font-semibold text-gray-900 after:absolute after:inset-0 after:content-[''] group-hover:text-brand-700 focus:outline-none dark:text-foreground">
                    {t.name}
                  </Link>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-gray-600">{t.description}</p>
                <ul className="mt-4 space-y-1.5 text-sm">
                  {t.guides.slice(0, 3).map((d) => (
                    <li key={d.href}>
                      <Link href={d.href} className="relative z-10 text-gray-700 hover:text-brand-700 hover:underline dark:text-foreground/80">
                        {d.meta.title}
                      </Link>
                    </li>
                  ))}
                </ul>
                <span className="mt-auto inline-flex items-center gap-1.5 pt-5 text-sm font-semibold text-brand-700">
                  {t.guides.length} {t.guides.length === 1 ? "guide" : "guides"}
                  <ArrowRightIcon className="size-3.5" aria-hidden />
                </span>
              </div>
            );
          })}
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 rounded-2xl border border-gray-200 bg-gray-50 p-6 sm:flex-row sm:items-center dark:border-border dark:bg-card">
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-foreground">Cannot find what you need?</h2>
            <p className="mt-1 text-sm text-gray-600">Send us a question. We reply by email, usually within two working days.</p>
          </div>
          <Link href="/support" className="inline-flex rounded-md bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700">
            Contact support
          </Link>
        </div>
      </section>
    </main>
  );
}
