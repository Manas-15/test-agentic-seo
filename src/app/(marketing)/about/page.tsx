import type { Metadata } from "next";
import Link from "next/link";
import { company } from "@/lib/company";

export const metadata: Metadata = {
  title: "About",
  description: "AgenticSEO is built by Andolasoft Inc., a software company with eight products of its own. It checks how ChatGPT and Gemini talk about your business, then writes and publishes the pages that close the gap.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-16">
      <h1 className="font-display text-4xl font-semibold tracking-[-0.03em] text-gray-900">About AgenticSEO</h1>
      <div className="mt-6 space-y-4 text-base leading-relaxed text-gray-700">
        <p>Every good story starts with a problem the hero cannot ignore. Ours was simple to say and hard to solve.</p>
        <p>
          When buyers asked ChatGPT or Gemini which software to choose, our own products were often missing from the answer. We build software for a
          living, so we did what we do best: we built the tool ourselves.
        </p>
        <p>
          That tool is AgenticSEO. It checks the questions buyers ask, shows whether the answers name your business, and writes, checks and publishes
          the pages that close the gap. The AI is included in the price.
        </p>
        <p>
          We used it on ourselves first, and it is working. Our own products are now getting found in the answers that matter. We are proud of that,
          and now we want to share the same approach with small teams around the world.
        </p>

        <h2 className="pt-4 font-display text-2xl font-semibold tracking-[-0.02em] text-gray-900">Meet the people behind it</h2>
        <p>
          <a href="https://x.com/Manasapasayat" target="_blank" rel="noopener" className="text-brand-700 underline">Manas</a> is the product manager leading AgenticSEO. His question for every feature is simple: does this help a small team get named when it
          matters? He keeps the product focused on the customer, and he is the first to say when a feature is not ready.
        </p>

        <h2 className="pt-4 font-display text-2xl font-semibold tracking-[-0.02em] text-gray-900">The company behind it</h2>
        <p>
          AgenticSEO is built and run by{" "}
          <a href="https://www.andolasoft.com" target="_blank" rel="noopener" className="text-brand-700 underline">{company.legalName}</a>, a software
          company based in San Jose, California. We design, build and sell our own software products, and we look after them ourselves, from the first
          line of code to the support inbox.
        </p>
        <p>
          Today we have eight products. We develop every one of them in-house and market them ourselves too. The team that builds AgenticSEO also uses
          it to get our own products found, so we feel every rough edge before you do.
        </p>

        <p>
          Questions, feedback or feature requests are welcome. <Link href="/support" className="text-brand-700 underline">Contact support</Link> and we
          reply by email.
        </p>
      </div>
    </main>
  );
}
