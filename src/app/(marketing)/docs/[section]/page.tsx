import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRightIcon } from "lucide-react";
import { DocsSidebar } from "@/components/marketing/docs-sidebar";
import { DOC_ICONS } from "@/components/marketing/docs-icons";
import { breadcrumbLd, JsonLd } from "@/components/marketing/json-ld";
import { DOC_SECTIONS, getDocs } from "@/lib/content";

type Props = { params: Promise<{ section: string }> };

export const dynamicParams = false;
export function generateStaticParams() {
  return DOC_SECTIONS.map((s) => ({ section: s.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { section } = await params;
  const s = DOC_SECTIONS.find((x) => x.slug === section);
  if (!s) return {};
  return { title: `${s.name} · Docs`, description: s.description, alternates: { canonical: `/docs/${s.slug}` } };
}

/** One docs topic: every guide in it as a row, like a table of contents. */
export default async function DocsSectionPage({ params }: Props) {
  const { section } = await params;
  const s = DOC_SECTIONS.find((x) => x.slug === section);
  if (!s) notFound();
  const guides = getDocs().filter((d) => d.section === s.slug);
  const Icon = DOC_ICONS[s.icon];
  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 lg:grid-cols-[250px_minmax(0,1fr)]">
      <JsonLd data={breadcrumbLd([{ name: "Docs", path: "/docs" }, { name: s.name, path: `/docs/${s.slug}` }])} />
      <aside className="hidden lg:sticky lg:top-20 lg:block lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto">
        <DocsSidebar currentSection={s.slug} />
      </aside>
      <main className="min-w-0">
        <nav aria-label="Breadcrumb" className="text-sm text-gray-500">
          <Link href="/docs" className="hover:text-brand-700">Docs</Link> <span aria-hidden>›</span> {s.name}
        </nav>
        <div className="mt-4 flex items-start gap-4">
          <span className="mt-1 flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300">
            <Icon className="size-5" aria-hidden />
          </span>
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-[-0.03em] text-gray-900 md:text-4xl dark:text-foreground">{s.name}</h1>
            <p className="mt-2 text-lg text-gray-600">{s.description}</p>
          </div>
        </div>
        <ul className="mt-8 space-y-3">
          {guides.map((d) => (
            <li key={d.href}>
              <Link href={d.href} className="group flex items-center justify-between gap-4 rounded-xl border border-gray-200 bg-white p-4 transition-colors hover:border-brand-300 dark:border-border dark:bg-card">
                <span>
                  <span className="block font-semibold text-gray-900 dark:text-foreground">{d.meta.title}</span>
                  <span className="mt-0.5 block text-sm text-gray-600">{d.meta.description}</span>
                </span>
                <ArrowRightIcon className="size-4 shrink-0 text-gray-400 group-hover:text-brand-700" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
