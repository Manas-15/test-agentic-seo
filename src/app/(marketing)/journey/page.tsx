import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { JsonLd, breadcrumbLd } from "@/components/marketing/json-ld";
import { formatDate, getJourneyChapters } from "@/lib/content";

export const metadata: Metadata = {
  title: "Our journey",
  description: "Why AgenticSEO exists, in our own words: where we started, what we built day by day, and where we are now.",
  alternates: { canonical: "/journey" },
};

export default function JourneyPage() {
  const chapters = getJourneyChapters();
  const days = chapters.reduce((n, c) => n + c.toc.filter((t) => t.level === 2).length, 0);
  return (
    <main>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Journey", path: "/journey" }])} />
      <section className="border-b border-gray-200">
        <div className="mx-auto max-w-3xl px-4 py-16">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">Journey</p>
          <h1 className="mt-3 font-display text-4xl font-semibold tracking-[-0.03em] text-gray-900 sm:text-5xl">Why AgenticSEO exists, in our own words</h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-gray-600">
            Product pages tell you what a tool does. This is the other half: where we started, what we built day by day, what we got wrong, and where we are now.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-4 py-14">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">The story so far</p>
        <h2 className="mt-3 text-2xl font-semibold tracking-tight text-gray-900">Read it in order, or start where you are curious</h2>
        <p className="mt-2 text-sm text-gray-600">
          Day 0 was October 20, 2026. {chapters.length} chapters, {days} entries. Each chapter stands on its own, and new ones are added as we write them.
        </p>

        <ol className="relative mt-10 space-y-6 border-l border-gray-200 pl-8">
          {chapters.map((c) => {
            const first = c.toc.find((t) => t.level === 2)?.text.split(":")[0];
            const lastDay = [...c.toc].reverse().find((t) => t.level === 2)?.text.split(":")[0];
            return (
              <li key={c.slug} className="relative">
                <span className="absolute -left-[2.9rem] flex h-7 w-7 items-center justify-center rounded-full border border-gray-300 bg-white text-xs font-semibold text-brand-700">{c.meta.chapter}</span>
                <Link href={`/journey/${c.slug}`} className="block rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition hover:border-brand-300 hover:shadow-md">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                    <span className="text-brand-700">Chapter {c.meta.chapter} · {c.meta.tag}</span>
                    <span className="mx-2">·</span>
                    {first === lastDay ? first : `${first} to ${lastDay}`}
                    <span className="mx-2">·</span>
                    {c.minutes} min read
                  </p>
                  <h3 className="mt-2 text-lg font-semibold text-gray-900">{c.meta.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-gray-600">{c.meta.description}</p>
                  <p className="mt-3 text-xs text-gray-500">Published {formatDate(c.meta.published)} · Updated {formatDate(c.meta.updated)}</p>
                  <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brand-700">
                    Read the chapter <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>

        <p className="mt-10 text-sm text-gray-600">
          More chapters are on the way. In the meantime, the <Link href="/changelog" className="font-medium text-brand-700 underline underline-offset-2">changelog</Link> records what we ship, release by release.
        </p>
      </section>
    </main>
  );
}
