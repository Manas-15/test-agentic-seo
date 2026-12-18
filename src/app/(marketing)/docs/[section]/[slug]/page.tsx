import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyPage } from "@/components/marketing/copy-page";
import { SummarizeWithAi } from "@/components/marketing/summarize-with-ai";
import { DocsSidebar } from "@/components/marketing/docs-sidebar";
import { Toc } from "@/components/marketing/toc";
import { breadcrumbLd, JsonLd } from "@/components/marketing/json-ld";
import { MARKETING_URL, SITE_URL } from "@/lib/company";
import { DOC_SECTIONS, getDoc, getDocMarkdown, getDocs } from "@/lib/content";

type Props = { params: Promise<{ section: string; slug: string }> };

export function generateStaticParams() {
  return getDocs().map((d) => ({ section: d.section, slug: d.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { section, slug } = await params;
  const doc = getDoc(section, slug);
  if (!doc) return {};
  return {
    title: `${doc.meta.title} · Docs`,
    description: doc.meta.description,
    alternates: { canonical: doc.href, types: { "text/markdown": `${doc.href}.md` } },
  };
}

export default async function DocPage({ params }: Props) {
  const { section, slug } = await params;
  const doc = getDoc(section, slug);
  if (!doc) notFound();
  const all = getDocs();
  const i = all.indexOf(doc);
  const prev = all[i - 1];
  const next = all[i + 1];
  const sectionName = DOC_SECTIONS.find((s) => s.slug === section)?.name ?? "";

  return (
    <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 lg:grid-cols-[250px_minmax(0,1fr)_200px]">
      <JsonLd
        data={breadcrumbLd([
          { name: "Docs", path: "/docs" },
          { name: sectionName, path: `/docs/${section}/${slug}` },
          { name: doc.meta.title, path: doc.href },
        ])}
      />
      <aside className="hidden lg:block lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
        <DocsSidebar currentHref={doc.href} />
      </aside>
      <article className="min-w-0 max-w-3xl">
        <div className="flex items-start justify-between gap-4">
          <nav aria-label="Breadcrumb" className="pt-2 text-sm text-gray-500">
            <Link href="/docs" className="hover:text-brand-700">Docs</Link> <span aria-hidden>›</span>{" "}
            <Link href={`/docs/${section}`} className="hover:text-brand-700">{sectionName}</Link>
          </nav>
          <CopyPage markdown={`# ${doc.meta.title}\n\n${getDocMarkdown(section, slug) ?? ""}`} pageUrl={`${MARKETING_URL}${doc.href}`} subject={`"${doc.meta.title}" in the AgenticSEO docs`} mcpUrl={`${SITE_URL}/api/mcp`} />
        </div>
        <h1 className="mt-4 font-display text-4xl font-semibold tracking-[-0.03em] text-gray-900 dark:text-foreground">{doc.meta.title}</h1>
        <p className="mt-3 text-lg text-gray-600">{doc.meta.description}</p>
        <p className="mt-4 text-sm text-gray-500">
          {sectionName} · {doc.minutes} min read
        </p>
        <div className="prose-site prose-docs mt-6 border-t border-gray-200 pt-6 dark:border-border" dangerouslySetInnerHTML={{ __html: doc.html }} />
        <div data-markdown-ignore="true" className="mt-12 flex flex-col items-start justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 p-5 sm:flex-row sm:items-center dark:border-border dark:bg-card">
          <div>
            <p className="font-semibold text-gray-900 dark:text-foreground">Still stuck?</p>
            <p className="mt-0.5 text-sm text-gray-600">Tell us what you tried on “{doc.meta.title}”. We reply by email.</p>
          </div>
          <Link href="/support" className="inline-flex shrink-0 rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
            Contact support
          </Link>
        </div>
        <div data-markdown-ignore="true" className="mt-14 grid gap-3 border-t border-gray-200 pt-6 sm:grid-cols-2">
          {prev ? (
            <Link href={prev.href} className="rounded-lg border border-gray-200 p-4 hover:border-brand-300">
              <div className="text-xs text-gray-500">Previous</div>
              <div className="mt-1 font-medium text-gray-900">{prev.meta.title}</div>
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link href={next.href} className="rounded-lg border border-gray-200 p-4 text-right hover:border-brand-300">
              <div className="text-xs text-gray-500">Next</div>
              <div className="mt-1 font-medium text-gray-900">{next.meta.title}</div>
            </Link>
          )}
        </div>
      </article>
      <aside className="hidden xl:block xl:sticky xl:top-20 xl:self-start">
        <div className="space-y-8">
          <Toc items={doc.toc.filter((t) => t.level === 2)} title="On this page" />
          <SummarizeWithAi path={doc.href} />
        </div>
      </aside>
    </div>
  );
}
