import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd, breadcrumbLd } from "@/components/marketing/json-ld";
import { Toc } from "@/components/marketing/toc";
import { formatDate, getLegalPage, getLegalPages } from "@/lib/content";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return getLegalPages().map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = getLegalPage((await params).slug);
  if (!page) return {};
  return { title: page.meta.title, description: page.meta.description, alternates: { canonical: `/legal/${page.slug}` } };
}

export default async function LegalPage({ params }: Props) {
  const { slug } = await params;
  const page = getLegalPage(slug);
  if (!page) notFound();
  const pages = getLegalPages();
  return (
    <main className="mx-auto grid max-w-6xl gap-10 px-4 py-12 lg:grid-cols-[200px_1fr_200px]">
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Legal", path: "/legal/terms" },
          { name: page.meta.title, path: `/legal/${page.slug}` },
        ])}
      />
      <nav aria-label="Legal pages" className="lg:sticky lg:top-24 lg:self-start">
        <div className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Legal</div>
        <ul className="flex flex-wrap gap-1 lg:block lg:space-y-1">
          {pages.map((p) => (
            <li key={p.slug}>
              <Link
                href={`/legal/${p.slug}`}
                className={cn("block rounded-md px-2.5 py-1.5 text-sm", p.slug === slug ? "bg-brand-50 font-medium text-brand-700" : "text-gray-600 hover:bg-gray-50 hover:text-gray-900")}
              >
                {p.meta.title}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <article className="min-w-0">
        <h1 className="text-4xl font-bold tracking-tight text-gray-900">{page.meta.title}</h1>
        <p className="mt-3 text-gray-600">{page.meta.description}</p>
        <p className="mt-2 text-sm text-gray-500">Last updated {formatDate(page.meta.updated)}</p>
        <div className="prose-site mt-8" dangerouslySetInnerHTML={{ __html: page.html }} />
      </article>
      <aside className="hidden lg:sticky lg:top-24 lg:block lg:self-start">
        <Toc items={page.toc.filter((t) => t.level === 2)} />
      </aside>
    </main>
  );
}
