import type { Metadata } from "next";
import { JsonLd, breadcrumbLd } from "@/components/marketing/json-ld";
import { RoadmapBoard } from "@/components/marketing/roadmap-board";
import { getRoadmap } from "@/lib/content";

export const metadata: Metadata = {
  title: "Product roadmap",
  description: "What AgenticSEO has planned, what is in progress, and what has shipped.",
  alternates: { canonical: "/roadmap" },
};

export default function RoadmapPage() {
  const { meta, sections } = getRoadmap();
  return (
    <main>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Roadmap", path: "/roadmap" }])} />
      <section className="border-b border-gray-200">
        <div className="mx-auto max-w-5xl px-4 py-16">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">Roadmap</p>
          <h1 className="mt-3 font-display text-4xl font-semibold tracking-[-0.03em] text-gray-900 sm:text-5xl">{meta.title}</h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-gray-600">{meta.description}</p>
        </div>
      </section>
      <RoadmapBoard sections={sections} />
    </main>
  );
}
