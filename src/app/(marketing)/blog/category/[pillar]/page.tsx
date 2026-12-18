import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CtaCard, SectionBar, StoryCard } from "@/components/marketing/blog-ui";
import { JsonLd, breadcrumbLd } from "@/components/marketing/json-ld";
import { pillarBySlug, PILLARS } from "@/lib/content";
import { loadPosts } from "@/lib/blog/store";

type Props = { params: Promise<{ pillar: string }> };

export function generateStaticParams() {
  return PILLARS.map((p) => ({ pillar: p.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = pillarBySlug((await params).pillar);
  if (!p) return {};
  return { title: `${p.name}: articles and guides`, description: p.description, alternates: { canonical: `/blog/category/${p.slug}` } };
}

export default async function PillarPage({ params }: Props) {
  const pillar = pillarBySlug((await params).pillar);
  if (!pillar) notFound();
  const posts = (await loadPosts()).filter((p) => p.meta.pillar === pillar.slug);
  const guide = posts.find((p) => p.meta.type === "guide" && p.meta.featured) ?? posts.find((p) => p.meta.type === "guide");
  return (
    <main>
      <JsonLd
        data={breadcrumbLd([
          { name: "Blog", path: "/blog" },
          { name: pillar.name, path: `/blog/category/${pillar.slug}` },
        ])}
      />
      <header className={`bg-gradient-to-br ${pillar.accent} text-white`}>
        <div className="mx-auto max-w-6xl px-4 py-14">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/80">{pillar.short}</p>
          <h1 className="mt-2 font-serif text-4xl font-bold tracking-tight sm:text-5xl">{pillar.name}</h1>
          <p className="mt-3 max-w-2xl text-lg text-white/90">{pillar.description}</p>
        </div>
      </header>
      <SectionBar active={pillar.slug} />
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 lg:grid-cols-[1fr_300px]">
        <div>
          {guide && (
            <div className="mb-10 rounded-xl border border-gray-200 bg-gray-50 p-6">
              <div className="text-xs font-bold uppercase tracking-wider text-gray-500">Start here</div>
              <div className="mt-3">
                <StoryCard post={guide} variant="row" />
              </div>
            </div>
          )}
          {posts.length === 0 ? (
            <p className="text-gray-500">New articles in this section are on the way.</p>
          ) : (
            <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2">
              {posts.map((p) => (
                <StoryCard key={p.slug} post={p} />
              ))}
            </div>
          )}
        </div>
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <CtaCard title="Measure, then fix" text="AgenticSEO checks ChatGPT and Gemini every week and turns lost prompts into published pages." />
        </aside>
      </div>
    </main>
  );
}
