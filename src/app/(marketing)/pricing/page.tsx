import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, CheckIcon, ChevronDownIcon, MinusIcon } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { JsonLd, breadcrumbLd, faqLd, softwareLd } from "@/components/marketing/json-ld";
import { PricingPlans, UsageEstimator } from "@/components/marketing/pricing-plans";
import { CREDIT_RULES, MARKET, PLANS, PRICING_FAQ } from "@/lib/pricing";

export const metadata: Metadata = {
  title: "Pricing: AI visibility and SEO agents from $0",
  description: "Free, Starter ($49) and Pro ($69) plans with monthly credits. The AI checks and article writing are included, with no API key to set up. Compare AgenticSEO with Otterly, Semrush, AthenaHQ, Scrunch and Profound prices.",
  alternates: { canonical: "/pricing" },
};

const Yes = () => <CheckIcon className="mx-auto size-4 text-emerald-600" aria-label="Yes" />;
const No = () => <MinusIcon className="mx-auto size-4 text-gray-300" aria-label="No" />;

export default function PricingPage() {
  return (
    <main>
      <JsonLd
        data={[
          softwareLd(PLANS.map((p) => ({ name: p.name, price: p.monthly }))),
          faqLd(PRICING_FAQ),
          breadcrumbLd([
            { name: "Home", path: "/" },
            { name: "Pricing", path: "/pricing" },
          ]),
        ]}
      />
      <section className="bg-gradient-to-b from-brand-50/60 to-white dark:from-primary/10 dark:to-background">
        <div className="mx-auto max-w-6xl px-4 pb-14 pt-16 text-center">
          <p className="text-sm font-semibold text-brand-600 dark:text-primary">Pricing</p>
          <h1 className="mx-auto mt-2 max-w-3xl font-display text-4xl font-semibold tracking-[-0.04em] text-gray-900 sm:text-5xl">Simple plans. Credits for everything. The AI is included.</h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-gray-600">
            Every plan runs the full loop: check ChatGPT and Gemini, write, fact-check, publish, measure again. You spend credits on each action. The AI is included, so there is no key to set up and no separate AI bill.
          </p>
          <div className="mt-10 text-left">
            <PricingPlans plans={PLANS} />
          </div>
          <p className="mt-6 text-sm text-gray-500">
            Prices in USD, before tax. 14-day money-back on your first payment. <Link href="/legal/refunds" className="underline">Refund policy</Link>.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="font-display text-2xl font-semibold tracking-[-0.03em] text-gray-900">What a credit buys</h2>
        <div className="mt-4 grid gap-6 text-gray-700 md:grid-cols-3">
          <p>
            <strong className="text-gray-900">One pool for everything.</strong> Credits are shared by all of your sites and every feature. Spend them on the sites that matter this month.
          </p>
          <p>
            <strong className="text-gray-900">You see the cost first.</strong> A prompt check and a new article have a fixed cost in credits, so you know what a month of work uses before you start.
          </p>
          <p>
            <strong className="text-gray-900">Failed work is free.</strong> If an article stops before a draft is saved, its credits come back.
          </p>
        </div>
        <div className="mt-8 overflow-hidden rounded-xl border border-gray-200 bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Action</TableHead>
                <TableHead className="text-right">Credits</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {CREDIT_RULES.map((r) => (
                <TableRow key={r.label}>
                  <TableCell>{r.label}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.cost === 0 ? "Free" : r.cost}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <p className="mt-3 text-xs text-gray-500">Monthly credits reset on each renewal and do not roll over. Free credits are given once and last 7 days from sign-up.</p>
      </section>

      <section className="border-y border-gray-200 bg-gray-50">
        <div className="mx-auto max-w-6xl px-4 py-14">
          <h2 className="font-display text-2xl font-semibold tracking-[-0.03em] text-gray-900">Estimate the credits you need</h2>
          <p className="mt-2 max-w-2xl text-gray-600">Move the sliders to see the credits a month of work uses, and the plan that covers it.</p>
          <div className="mt-6">
            <UsageEstimator />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="font-display text-2xl font-semibold tracking-[-0.03em] text-gray-900">How our price compares</h2>
        <p className="mt-2 max-w-3xl text-gray-600">
          Entry prices of popular AI visibility tools. Most track only, and include the AI cost in the price. Prices checked November 2026; check each vendor for current prices.
        </p>
        <div className="mt-6 rounded-xl border border-gray-200 bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tool</TableHead>
                <TableHead>What it is</TableHead>
                <TableHead>Entry price / month</TableHead>
                <TableHead className="text-center">Tracks AI answers</TableHead>
                <TableHead className="text-center">Writes content</TableHead>
                <TableHead className="text-center">Publishes</TableHead>
                <TableHead>AI cost</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {MARKET.map((m) => (
                <TableRow key={m.tool} className={m.tool === "AgenticSEO" ? "bg-brand-50/60 font-medium" : ""}>
                  <TableCell>
                    {m.slug ? (
                      <Link href={`/alternatives/${m.slug}`} className="text-brand-700 hover:underline">
                        {m.tool}
                      </Link>
                    ) : (
                      m.tool
                    )}
                  </TableCell>
                  <TableCell className="whitespace-normal text-gray-600">{m.type}</TableCell>
                  <TableCell>{m.entry}</TableCell>
                  <TableCell>{m.tracks ? <Yes /> : <No />}</TableCell>
                  <TableCell>{m.writes ? <Yes /> : <No />}</TableCell>
                  <TableCell>{m.publishes ? <Yes /> : <No />}</TableCell>
                  <TableCell className="text-gray-600">{m.aiCost}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <p className="mt-3 text-xs text-gray-500">
          Some tools track more AI engines than we do today (we check ChatGPT and Gemini). See the full comparisons on our <Link href="/alternatives" className="underline">alternatives pages</Link>.
        </p>
      </section>

      <section className="mx-auto max-w-3xl px-4 pb-20">
        <h2 className="font-display text-2xl font-semibold tracking-[-0.03em] text-gray-900">Pricing questions</h2>
        <div className="mt-4 divide-y divide-gray-200 border-y border-gray-200">
          {PRICING_FAQ.map((f) => (
            <details key={f.q} className="group py-3">
              <summary className="flex cursor-pointer list-none items-start justify-between gap-4 text-left text-base font-medium text-gray-900 [&::-webkit-details-marker]:hidden">
                {f.q}
                <ChevronDownIcon className="mt-1 size-4 shrink-0 text-gray-500 transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <p className="mt-2 text-sm text-gray-600">{f.a}</p>
            </details>
          ))}
        </div>
        <div className="mt-10 rounded-xl bg-brand-600 p-8 text-center text-white">
          <h2 className="text-2xl font-bold">Start free. Upgrade when the numbers move.</h2>
          <p className="mt-2 text-brand-100">50 free credits, ChatGPT and Gemini. No card needed.</p>
          <Link href="/waitlist" className="mt-5 inline-flex items-center gap-1 rounded-md bg-white px-5 py-2.5 text-sm font-semibold text-brand-700 hover:bg-brand-50">
            Join the waitlist
            <ArrowUpRight className="size-4" aria-hidden />
          </Link>
        </div>
      </section>
    </main>
  );
}
