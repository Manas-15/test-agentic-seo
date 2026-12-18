import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { JsonLd, breadcrumbLd } from "@/components/marketing/json-ld";
import { SummarizeWithAi } from "@/components/marketing/summarize-with-ai";
import { Toc } from "@/components/marketing/toc";
import { formatDate, getJourneyChapter, getJourneyChapters } from "@/lib/content";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return getJourneyChapters().map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = getJourneyChapter((await params).slug);
  if (!c) return {};
  return { title: c.meta.title, description: c.meta.description, alternates: { canonical: `/journey/${c.slug}` } };
}

export default async function JourneyChapterPage({ params }: Props) {
  const { slug } = await params;
  const chapters = getJourneyChapters();
  const i = chapters.findIndex((c) => c.slug === slug);
  if (i < 0) notFound();
  const c = chapters[i];
  const prev = chapters[i - 1];
  const next = chapters[i + 1];
  return (
    <main className="mx-auto grid max-w-5xl gap-10 px-4 py-12 lg:grid-cols-[1fr_220px]">
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Journey", path: "/journey" },
          { name: c.meta.title, path: `/journey/${c.slug}` },
        ])}
      />
      <article className="min-w-0">
        <Link href="/journey" className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> All chapters
        </Link>
        <p className="mt-6 text-xs font-semibold uppercase tracking-wide text-gray-500">
          <span className="text-brand-700">Chapter {c.meta.chapter} · {c.meta.tag}</span>
          <span className="mx-2">·</span>Published {formatDate(c.meta.published)}
          <span className="mx-2">·</span>Updated {formatDate(c.meta.updated)}
          <span className="mx-2">·</span>{c.minutes} min read
        </p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-[-0.03em] text-gray-900">{c.meta.title}</h1>
        <div className="prose-site mt-8" dangerouslySetInnerHTML={{ __html: c.html }} />

        <nav aria-label="Chapters" className="mt-14 grid gap-4 border-t border-gray-200 pt-8 sm:grid-cols-2">
          {prev ? (
            <Link href={`/journey/${prev.slug}`} className="rounded-xl border border-gray-200 p-4 hover:border-brand-300">
              <span className="flex items-center gap-1 text-xs text-gray-500"><ArrowLeft className="h-3 w-3" /> Previous chapter</span>
              <span className="mt-1 block text-sm font-semibold text-gray-900">{prev.meta.title}</span>
            </Link>
          ) : <span />}
          {next ? (
            <Link href={`/journey/${next.slug}`} className="rounded-xl border border-gray-200 p-4 text-right hover:border-brand-300">
              <span className="flex items-center justify-end gap-1 text-xs text-gray-500">Next chapter <ArrowRight className="h-3 w-3" /></span>
              <span className="mt-1 block text-sm font-semibold text-gray-900">{next.meta.title}</span>
            </Link>
          ) : null}
        </nav>
      </article>
      <aside className="hidden lg:sticky lg:top-24 lg:block lg:self-start">
        <div className="space-y-8">
          <Toc items={c.toc.filter((t) => t.level === 2)} />
          <SummarizeWithAi path={`/journey/${c.slug}`} />
        </div>
      </aside>
    </main>
  );
}
