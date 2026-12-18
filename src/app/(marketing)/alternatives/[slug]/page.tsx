import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { CheckIcon, MinusIcon } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { JsonLd, breadcrumbLd, faqLd } from "@/components/marketing/json-ld";
import { CtaCard } from "@/components/marketing/blog-ui";
import { Toc } from "@/components/marketing/toc";
import { formatDate, getAlternative, getAlternatives } from "@/lib/content";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return getAlternatives().map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const alt = getAlternative((await params).slug);
  if (!alt) return {};
  return { title: alt.meta.title, description: alt.meta.description, alternates: { canonical: `/alternatives/${alt.slug}` } };
}

export default async function AlternativePage({ params }: Props) {
  const { slug } = await params;
  const alt = getAlternative(slug);
  if (!alt) notFound();
  const m = alt.meta;
  const others = getAlternatives().filter((a) => a.slug !== slug).slice(0, 4);

  return (
    <main>
      <JsonLd
        data={[
          breadcrumbLd([
            { name: "Home", path: "/" },
            { name: "Alternatives", path: "/alternatives" },
            { name: `${m.competitor} alternatives`, path: `/alternatives/${slug}` },
          ]),
          ...(m.faq.length ? [faqLd(m.faq)] : []),
        ]}
      />
      <header className="border-b border-gray-200 bg-gradient-to-b from-brand-50/60 to-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 lg:grid-cols-[1.2fr_1fr] lg:items-center">
          <div>
            <nav aria-label="Breadcrumb" className="text-xs text-gray-500">
              <Link href="/alternatives" className="hover:underline">
                Alternatives
              </Link>{" "}
              / {m.competitor}
            </nav>
            <h1 className="mt-4 text-4xl font-bold leading-tight tracking-tight text-gray-900 sm:text-5xl">{m.title}</h1>
            <p className="mt-4 text-lg text-gray-600">{m.description}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild size="lg" className="bg-brand-600 text-white hover:bg-brand-700">
                <Link href="/waitlist">Join the waitlist<ArrowUpRight className="size-4" aria-hidden /></Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="#compare">See the comparison</Link>
              </Button>
            </div>
            <p className="mt-4 text-xs text-gray-500">
              Updated {formatDate(m.updated || m.date)}. Prices checked November 2026. Check {m.competitor}&apos;s site for current prices.
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl border border-gray-200 bg-white p-4">
              <dt className="text-xs uppercase tracking-wide text-gray-500">{m.competitor}</dt>
              <dd className="mt-1 font-semibold text-gray-900">{m.competitorPrice}</dd>
            </div>
            <div className="rounded-xl border border-brand-200 bg-white p-4 ring-1 ring-brand-100">
              <dt className="text-xs uppercase tracking-wide text-brand-700">AgenticSEO</dt>
              <dd className="mt-1 font-semibold text-gray-900">{m.agenticPrice}</dd>
            </div>
            <div className="col-span-2 rounded-xl border border-gray-200 bg-white p-4">
              <dt className="text-xs uppercase tracking-wide text-gray-500">Best for</dt>
              <dd className="mt-1 text-gray-800">{m.bestFor}</dd>
            </div>
          </dl>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-12 px-4 py-14 lg:grid-cols-[1fr_260px]">
        <article className="min-w-0 max-w-[720px]">
          <section id="compare" className="scroll-mt-24">
            <h2 className="text-2xl font-bold tracking-tight text-gray-900">{m.competitor} vs AgenticSEO at a glance</h2>
            <div className="table-wrap mt-5 overflow-x-auto rounded-xl border border-gray-200">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-gray-600">
                  <tr>
                    <th className="px-4 py-3 font-medium">Feature</th>
                    <th className="px-4 py-3 font-medium">{m.competitor}</th>
                    <th className="px-4 py-3 font-medium text-brand-700">AgenticSEO</th>
                  </tr>
                </thead>
                <tbody>
                  {m.compare.map((r) => (
                    <tr key={r.feature} className="border-t border-gray-100">
                      <td className="px-4 py-3 text-gray-900">{r.feature}</td>
                      <td className="px-4 py-3 text-gray-700">{r.them}</td>
                      <td className="px-4 py-3 font-medium text-gray-900">{r.us}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-gray-500">Checked against public product pages in October 2026. Features change; check the vendor site before you decide.</p>
          </section>

          <section className="mt-12">
            <h2 className="text-2xl font-bold tracking-tight text-gray-900">When to switch</h2>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-gray-200 p-5">
                <h3 className="font-semibold text-gray-900">Consider switching if</h3>
                <ul className="mt-3 space-y-2 text-sm text-gray-700">
                  {m.switchIf.map((r) => (
                    <li key={r} className="flex gap-2">
                      <CheckIcon className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
                      {r}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl border border-gray-200 p-5">
                <h3 className="font-semibold text-gray-900">Stay with {m.competitor} if</h3>
                <ul className="mt-3 space-y-2 text-sm text-gray-700">
                  {m.stayIf.map((r) => (
                    <li key={r} className="flex gap-2">
                      <MinusIcon className="mt-0.5 size-4 shrink-0 text-gray-400" aria-hidden />
                      {r}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          <section className="prose-site mt-12" dangerouslySetInnerHTML={{ __html: alt.html }} />

          <section className="mt-12">
            <h2 className="text-2xl font-bold tracking-tight text-gray-900">Top {m.competitor} alternatives</h2>
            <ol className="mt-5 space-y-4">
              {m.alternatives.map((a, i) => (
                <li key={a.name} className={`rounded-xl border p-5 ${i === 0 ? "border-brand-300 bg-brand-50/40" : "border-gray-200"}`}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-semibold text-gray-900">
                      {i + 1}. {a.name}
                    </h3>
                    <span className="text-sm font-medium text-gray-700">{a.price}</span>
                  </div>
                  <p className="mt-1 text-sm text-gray-600">{a.bestFor}</p>
                </li>
              ))}
            </ol>
          </section>

          {m.faq.length > 0 && (
            <section className="mt-12">
              <h2 className="text-2xl font-bold tracking-tight text-gray-900">Questions about {m.competitor} alternatives</h2>
              <Accordion type="multiple" className="mt-4">
                {m.faq.map((f) => (
                  <AccordionItem key={f.q} value={f.q}>
                    <AccordionTrigger className="text-left font-semibold">{f.q}</AccordionTrigger>
                    <AccordionContent className="text-gray-700">{f.a}</AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </section>
          )}

          <div className="mt-12 rounded-2xl bg-brand-600 p-8 text-white">
            <h2 className="text-2xl font-bold">Try AgenticSEO on your own prompts</h2>
            <p className="mt-2 text-brand-100">Start free with 3 prompts shown. The AI is included. No key to set up.</p>
            <Link href="/waitlist" className="mt-5 inline-flex items-center gap-1 rounded-md bg-white px-5 py-2.5 text-sm font-semibold text-brand-700 hover:bg-brand-50">
              Join the waitlist
              <ArrowUpRight className="size-4" aria-hidden />
            </Link>
          </div>
        </article>
        <aside className="hidden lg:block">
          <div className="sticky top-24 space-y-8">
            <Toc
              items={[
                { id: "compare", text: "Comparison at a glance", level: 2 },
                { id: "when-to-switch", text: "When to switch", level: 2 },
              ]}
            />
            <CtaCard title={`Switching from ${m.competitor}?`} text="Export your prompts, rebuild the competitor list, and run one baseline week." />
            <div>
              <div className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Other comparisons</div>
              <ul className="space-y-2 text-sm">
                {others.map((o) => (
                  <li key={o.slug}>
                    <Link href={`/alternatives/${o.slug}`} className="text-brand-700 hover:underline">
                      {o.meta.competitor} alternatives
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
