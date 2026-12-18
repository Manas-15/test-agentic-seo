import type { Faq } from "@/lib/content";
import { faqLd, JsonLd } from "@/components/marketing/json-ld";

/** How it works: numbered steps. Used on each free tool page. */
export function HowItWorks({ steps }: { steps: { title: string; text: string }[] }) {
  return (
    <section aria-labelledby="how-it-works" className="mt-14">
      <h2 id="how-it-works" className="text-2xl font-semibold tracking-tight text-gray-900">
        How it works
      </h2>
      <ol className="mt-6 grid gap-4 md:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.title} className="rounded-xl border border-gray-200 bg-white p-5">
            <span className="flex size-8 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-700">{i + 1}</span>
            <h3 className="mt-3 font-semibold text-gray-900">{s.title}</h3>
            <p className="mt-1 text-sm text-gray-600">{s.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** FAQ: questions and answers, with FAQPage structured data. */
export function FaqSection({ faq }: { faq: Faq[] }) {
  return (
    <section aria-labelledby="faq" className="mt-14">
      <JsonLd data={faqLd(faq)} />
      <h2 id="faq" className="text-2xl font-semibold tracking-tight text-gray-900">
        Frequently asked questions
      </h2>
      <div className="mt-6 divide-y divide-gray-200 rounded-xl border border-gray-200 bg-white">
        {faq.map((f) => (
          <details key={f.q} className="group p-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-gray-900">
              {f.q}
              <span aria-hidden className="text-brand-600 transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="mt-3 text-sm leading-relaxed text-gray-600">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
