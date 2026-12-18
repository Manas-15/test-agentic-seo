import type { Metadata } from "next";
import Link from "next/link";
import { AnswerCover, Byline, CtaCard, Kicker, ScrollRail, SectionBar, StoryCard } from "@/components/marketing/blog-ui";
import { JsonLd, abs } from "@/components/marketing/json-ld";
import { PILLARS } from "@/lib/content";
import { loadPosts } from "@/lib/blog/store";

export const metadata: Metadata = {
  title: "The AI Visibility Journal: GEO, AEO and AI search research",
  description: "Research, tool reviews and playbooks on getting your brand cited and recommended in ChatGPT, Gemini and AI search. Updated weekly.",
  alternates: { canonical: "/blog", types: { "application/rss+xml": "/blog/rss.xml" } },
};

export default async function BlogIndex() {
  const posts = await loadPosts();
  const featured = posts.filter((p) => p.meta.featured);
  const lead = featured[0] ?? posts[0];
  const secondary = posts.filter((p) => p !== lead).slice(0, 4);
  const shown = new Set([lead, ...secondary].filter(Boolean).map((p) => p.slug));
  const latest = posts.filter((p) => !shown.has(p.slug)).slice(0, 6);
  const mostRead = (featured.length > 1 ? featured : posts).slice(0, 5);

  return (
    <main className="bg-white">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Blog",
          name: "The AI Visibility Journal",
          url: abs("/blog"),
          blogPost: posts.map((p) => ({ "@type": "BlogPosting", headline: p.meta.title, url: abs(`/blog/${p.slug}`), datePublished: p.meta.date })),
        }}
      />
      <header className="mx-auto max-w-6xl px-4 pb-6 pt-10 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gray-500">AgenticSEO presents</p>
        <h1 className="mt-2 font-serif text-4xl font-bold tracking-tight text-gray-900 sm:text-6xl">The AI Visibility Journal</h1>
        <p className="mx-auto mt-3 max-w-2xl text-gray-600">Research, reviews and playbooks on how ChatGPT, Gemini and AI search choose the brands they recommend.</p>
      </header>
      <SectionBar />

      {!lead ? (
        <p className="mx-auto max-w-6xl px-4 py-20 text-center text-gray-500">The first stories are on the way.</p>
      ) : (
        <>
          <section className="mx-auto grid max-w-6xl gap-10 px-4 py-10 lg:grid-cols-[1.6fr_1fr]">
            <article className="group">
              <Link href={`/blog/${lead.slug}`} tabIndex={-1}>
                <AnswerCover post={lead} />
              </Link>
              <div className="mt-5">
                <Kicker pillar={lead.meta.pillar} />
                <h2 className="mt-2 font-serif text-3xl font-bold leading-tight tracking-tight text-gray-900 group-hover:text-brand-700 sm:text-4xl">
                  <Link href={`/blog/${lead.slug}`}>{lead.meta.title}</Link>
                </h2>
                <p className="mt-3 text-lg text-gray-600">{lead.meta.description}</p>
                <Byline post={lead} className="mt-3 text-sm" />
              </div>
            </article>
            <div className="divide-y divide-gray-200 border-t border-gray-900 lg:border-t-0">
              {secondary.map((p) => (
                <div key={p.slug} className="py-5 first:pt-5 lg:first:pt-0">
                  <StoryCard post={p} variant="row" />
                </div>
              ))}
            </div>
          </section>

          <section className="border-t border-gray-200 bg-gray-50/70">
            <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 lg:grid-cols-[1fr_300px]">
              <div>
                <h2 className="border-b-2 border-gray-900 pb-2 text-sm font-bold uppercase tracking-wider text-gray-900">Latest</h2>
                <div className="mt-6 grid gap-x-6 gap-y-10 sm:grid-cols-2 xl:grid-cols-3">
                  {latest.map((p) => (
                    <StoryCard key={p.slug} post={p} />
                  ))}
                </div>
              </div>
              <aside className="space-y-8">
                <div>
                  <h2 className="border-b-2 border-gray-900 pb-2 text-sm font-bold uppercase tracking-wider text-gray-900">Most read</h2>
                  <ol className="mt-4 space-y-5">
                    {mostRead.map((p, i) => (
                      <li key={p.slug} className="grid grid-cols-[32px_1fr] gap-2">
                        <span className="font-serif text-3xl font-bold leading-none text-brand-200">{i + 1}</span>
                        <StoryCard post={p} variant="compact" />
                      </li>
                    ))}
                  </ol>
                </div>
                <CtaCard title="Does ChatGPT recommend you?" text="Track the prompts your buyers ask, see your mention rate, and let agents ship the pages that close the gap." />
              </aside>
            </div>
          </section>

          <ScrollRail title="Latest comparisons" posts={posts.filter((p) => p.meta.type === "comparison").slice(0, 8)} />
          <ScrollRail title="Listicles" posts={posts.filter((p) => p.meta.type === "listicle").slice(0, 8)} />

          {PILLARS.map((pillar) => {
            const list = posts.filter((p) => p.meta.pillar === pillar.slug).slice(0, 4);
            if (!list.length) return null;
            return (
              <section key={pillar.slug} className="mx-auto max-w-6xl px-4 py-10">
                <div className="flex items-end justify-between border-b-2 border-gray-900 pb-2">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-gray-900">{pillar.name}</h2>
                  <Link href={`/blog/category/${pillar.slug}`} className="text-sm font-medium text-brand-700 hover:underline">
                    More in {pillar.name} →
                  </Link>
                </div>
                <p className="mt-3 max-w-2xl text-sm text-gray-600">{pillar.description}</p>
                <div className="mt-6 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
                  {list.map((p) => (
                    <StoryCard key={p.slug} post={p} />
                  ))}
                </div>
              </section>
            );
          })}
        </>
      )}
    </main>
  );
}
