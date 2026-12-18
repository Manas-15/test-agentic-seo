import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { AnswerCover, CtaCard, Kicker, StoryCard } from "@/components/marketing/blog-ui";
import { JsonLd, abs, articleLd, breadcrumbLd, faqLd } from "@/components/marketing/json-ld";
import { SummarizeWithAi } from "@/components/marketing/summarize-with-ai";
import { Toc } from "@/components/marketing/toc";
import { formatDate, getPosts, pillarBySlug } from "@/lib/content";
import { loadPost, loadPosts } from "@/lib/blog/store";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return getPosts().map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await loadPost((await params).slug);
  if (!post) return {};
  const url = `/blog/${post.slug}`;
  return {
    title: post.meta.title,
    description: post.meta.description,
    keywords: [post.meta.keyword, ...post.meta.tags].filter((k): k is string => Boolean(k)),
    alternates: { canonical: url },
    openGraph: { type: "article", title: post.meta.title, description: post.meta.description, url, publishedTime: post.meta.date, modifiedTime: post.meta.updated || post.meta.date, authors: [post.meta.author] },
    twitter: { card: "summary_large_image", title: post.meta.title, description: post.meta.description },
  };
}

/** Splits the article after its second H2 so a CTA can sit mid-article. */
function splitHtml(html: string) {
  const idx = [...html.matchAll(/<h2 /g)].map((m) => m.index ?? 0);
  if (idx.length < 4) return [html, ""];
  return [html.slice(0, idx[2]), html.slice(idx[2])];
}

export default async function PostPage({ params }: Props) {
  const { slug } = await params;
  const post = await loadPost(slug);
  if (!post) notFound();
  const pillar = pillarBySlug(post.meta.pillar);
  const url = `/blog/${post.slug}`;
  const all = await loadPosts();
  const related = [...all.filter((p) => p.slug !== slug && p.meta.pillar === post.meta.pillar), ...all.filter((p) => p.slug !== slug && p.meta.pillar !== post.meta.pillar)].slice(0, 3);
  const [first, rest] = splitHtml(post.html);
  const share = encodeURIComponent(abs(url));

  return (
    <main className="bg-white">
      <JsonLd
        data={[
          articleLd({ title: post.meta.title, description: post.meta.description, path: url, date: post.meta.date, updated: post.meta.updated, author: post.meta.author, section: pillar?.name }),
          breadcrumbLd([
            { name: "Blog", path: "/blog" },
            ...(pillar ? [{ name: pillar.name, path: `/blog/category/${pillar.slug}` }] : []),
            { name: post.meta.title, path: url },
          ]),
          ...(post.meta.faq.length ? [faqLd(post.meta.faq)] : []),
        ]}
      />
      <header className="mx-auto max-w-4xl px-4 pt-10 text-center">
        <nav aria-label="Breadcrumb" className="text-xs text-gray-500">
          <Link href="/blog" className="hover:underline">
            Blog
          </Link>
          {pillar && (
            <>
              {" / "}
              <Link href={`/blog/category/${pillar.slug}`} className="hover:underline">
                {pillar.name}
              </Link>
            </>
          )}
        </nav>
        <div className="mt-4">
          <Kicker pillar={post.meta.pillar} />
        </div>
        <h1 className="mt-3 font-serif text-4xl font-bold leading-[1.1] tracking-tight text-gray-900 sm:text-5xl">{post.meta.title}</h1>
        <p className="mx-auto mt-4 max-w-2xl text-xl leading-relaxed text-gray-600">{post.meta.description}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-gray-500">
          <span className="font-medium text-gray-900">By {post.meta.author}</span>
          <span aria-hidden>·</span>
          <time dateTime={post.meta.date}>{formatDate(post.meta.date)}</time>
          {post.meta.updated && post.meta.updated !== post.meta.date && (
            <>
              <span aria-hidden>·</span>
              <span>
                Updated <time dateTime={post.meta.updated}>{formatDate(post.meta.updated)}</time>
              </span>
            </>
          )}
          <span aria-hidden>·</span>
          <span>{post.minutes} min read</span>
        </div>
      </header>
      <div className="mx-auto mt-8 max-w-5xl px-4">
        <AnswerCover post={post} className="mx-auto w-full max-w-[746px]" />
      </div>

      <div className="mx-auto grid max-w-6xl gap-12 px-4 py-12 lg:grid-cols-[1fr_280px]">
        <article className="mx-auto w-full min-w-0 max-w-[720px]">
          <div className="prose-site" dangerouslySetInnerHTML={{ __html: first }} />
          {rest && (
            <>
              <CtaCard
                className="my-10"
                title="See which prompts you lose to competitors"
                text="AgenticSEO asks ChatGPT and Gemini your buyers' questions several times each week and shows your mention rate per prompt."
              />
              <div className="prose-site" dangerouslySetInnerHTML={{ __html: rest }} />
            </>
          )}

          {post.meta.faq.length > 0 && (
            <section className="mt-12" aria-labelledby="faq">
              <h2 id="faq" className="text-2xl font-bold tracking-tight text-gray-900">
                Frequently asked questions
              </h2>
              <Accordion type="multiple" className="mt-4">
                {post.meta.faq.map((f) => (
                  <AccordionItem key={f.q} value={f.q}>
                    <AccordionTrigger className="text-left text-base font-semibold">{f.q}</AccordionTrigger>
                    <AccordionContent className="text-base leading-relaxed text-gray-700">{f.a}</AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </section>
          )}

          <div className="mt-10 flex flex-wrap items-center gap-3 border-t border-gray-200 pt-6 text-sm">
            <span className="font-medium text-gray-900">Share</span>
            <a className="rounded-md border border-gray-200 px-3 py-1.5 text-gray-700 hover:bg-gray-50" href={`https://www.linkedin.com/sharing/share-offsite/?url=${share}`} target="_blank" rel="noopener noreferrer">
              LinkedIn
            </a>
            {post.meta.tags.map((t) => (
              <span key={t} className="rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-600">
                {t}
              </span>
            ))}
          </div>

          <div className="mt-10 rounded-2xl bg-brand-600 p-8 text-white">
            <h2 className="text-2xl font-bold">Get cited in ChatGPT and Gemini. Every week.</h2>
            <p className="mt-2 text-brand-100">Agents find the prompts you lose, write fact-checked pages, publish them and measure again. The AI is included.</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link href="/waitlist" className="inline-flex items-center gap-1 rounded-md bg-white px-5 py-2.5 text-sm font-semibold text-brand-700 hover:bg-brand-50">
                Join the waitlist
                <ArrowUpRight className="size-4" aria-hidden />
              </Link>
              <Link href="/pricing" className="rounded-md border border-white/40 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10">
                See pricing
              </Link>
            </div>
          </div>
        </article>

        <aside className="hidden lg:block">
          <div className="sticky top-24 space-y-8">
            <Toc items={post.toc.filter((t) => t.level === 2)} />
            <SummarizeWithAi path={url} />
            <CtaCard title="Is your brand in the answer?" text="Free plan: 3 prompts shown, 3 runs each, in ChatGPT and Gemini." />
          </div>
        </aside>
      </div>

      {related.length > 0 && (
        <section className="border-t border-gray-200 bg-gray-50/70">
          <div className="mx-auto max-w-6xl px-4 py-12">
            <h2 className="border-b-2 border-gray-900 pb-2 text-sm font-bold uppercase tracking-wider text-gray-900">Read next</h2>
            <div className="mt-6 grid gap-x-6 gap-y-10 md:grid-cols-3">
              {related.map((p) => (
                <StoryCard key={p.slug} post={p} />
              ))}
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
