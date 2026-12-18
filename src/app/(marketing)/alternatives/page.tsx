import type { Metadata } from "next";
import Link from "next/link";
import { getAlternatives } from "@/lib/content";
import { breadcrumbLd, JsonLd } from "@/components/marketing/json-ld";

export const metadata: Metadata = {
  title: "AI visibility tool alternatives: compare prices and features",
  description: "Compare Profound, Otterly, Peec AI, AthenaHQ, Scrunch, Semrush, Ahrefs, Writesonic, LLMrefs, Rankscale, Rank Prompt and more. Prices, what each tool tracks, and whether it writes and publishes.",
  alternates: { canonical: "/alternatives" },
};

export default function AlternativesIndex() {
  const alts = getAlternatives();
  return (
    <main className="mx-auto max-w-6xl px-4 py-14">
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Alternatives", path: "/alternatives" }])} />
      <p className="text-sm font-semibold text-brand-600">Compare</p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight text-gray-900">AI visibility tool alternatives</h1>
      <p className="mt-3 max-w-2xl text-lg text-gray-600">
        Honest comparisons with the tools buyers look at. Each page says what the tool does well, where it falls short and what it costs.
      </p>
      <div className="mt-10 grid gap-4 md:grid-cols-2">
        {alts.map((a) => (
          <Link key={a.slug} href={`/alternatives/${a.slug}`} className="group rounded-xl border border-gray-200 bg-white p-6 transition-colors hover:border-brand-300">
            <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">{a.meta.category}</div>
            <h2 className="mt-2 text-xl font-semibold text-gray-900 group-hover:text-brand-700">{a.meta.competitor} alternatives</h2>
            <p className="mt-2 text-sm text-gray-600">{a.meta.description}</p>
            <div className="mt-4 flex flex-wrap gap-4 text-sm">
              <span className="text-gray-700">
                <span className="text-gray-500">{a.meta.competitor}:</span> {a.meta.competitorPrice}
              </span>
              <span className="text-gray-700">
                <span className="text-gray-500">AgenticSEO:</span> {a.meta.agenticPrice}
              </span>
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}
