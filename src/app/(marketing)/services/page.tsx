import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, CheckIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BookingButton } from "@/components/marketing/booking-button";
import { ContactDialog } from "@/components/marketing/contact-dialog";
import { JsonLd, breadcrumbLd } from "@/components/marketing/json-ld";
import { BOOKING_URL, SERVICES, TEAMS, type TeamCard } from "@/lib/services";

export const metadata: Metadata = {
  title: "Services: AI visibility, content and SEO, done for you",
  description: "What AgenticSEO does for your site each week: AI visibility tracking, keyword research, articles with a QA gate, publishing and audits. Plus our free tools, with before and after scores.",
  alternates: { canonical: "/services" },
};

/** Single circle progress ring. The arc shows the "now" value; the text under it shows before → now. */
function CircleProgress({ before, now }: { before: number; now: number }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const v = Math.min(100, Math.max(0, now));
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative size-20" role="img" aria-label={`From ${before}% to ${now}%`}>
        <svg viewBox="0 0 64 64" className="size-full -rotate-90" aria-hidden>
          <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" className="stroke-gray-200" />
          <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" strokeLinecap="round" className="stroke-brand-600" strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-sm font-semibold tabular-nums text-gray-900">{v}%</span>
      </div>
      <span className="text-sm font-medium tabular-nums text-gray-700">
        {before}% <span aria-hidden>→</span> {now}%
      </span>
    </div>
  );
}

function TeamCardView({ t }: { t: TeamCard }) {
  return (
    <li className="flex flex-col items-center rounded-xl border border-gray-200 bg-white p-6 text-center">
      <a href={t.href} target="_blank" rel="noopener noreferrer" className="flex h-12 items-center">
        {/* Plain <img>: logos are local files, sized to a fixed height. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={t.logo} alt={`${t.name} logo`} width={48} height={48} className="size-12 rounded-lg object-contain" loading="lazy" />
      </a>
      <a href={t.href} target="_blank" rel="noopener noreferrer" className="mt-3 font-semibold text-gray-900 hover:text-brand-700">
        {t.name}
      </a>
      <div className="mt-5">
        <CircleProgress before={t.before} now={t.now} />
      </div>
    </li>
  );
}

export default function ServicesPage() {
  return (
    <main>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Services", path: "/services" }])} />

      <section className="bg-gradient-to-b from-brand-50/60 to-white">
        <div className="mx-auto max-w-6xl px-4 pb-14 pt-16 text-center">
          <p className="text-sm font-semibold text-brand-600">Services</p>
          <h1 className="mx-auto mt-2 max-w-3xl font-display text-4xl font-semibold tracking-[-0.04em] text-gray-900 sm:text-5xl">
            We help your site get cited in ChatGPT and Gemini, and ranked in Google.
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-gray-600">
            AgenticSEO checks how ChatGPT and Gemini talk about your business, writes the articles that fill the gaps, and publishes only what passes our QA. You approve what goes live.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {BOOKING_URL ? (
              <BookingButton url={BOOKING_URL} className="bg-brand-600 px-5 text-white hover:bg-brand-700" />
            ) : (
              <Button asChild size="lg" className="bg-brand-600 px-5 text-white hover:bg-brand-700">
                <Link href="/support">
                  Book a call
                  <ArrowUpRight className="size-4" aria-hidden />
                </Link>
              </Button>
            )}
            <ContactDialog />
          </div>
        </div>
      </section>

      <section className="border-y border-gray-200 bg-gray-50">
        <div className="mx-auto max-w-6xl px-4 py-14">
          <h2 className="font-display text-2xl font-semibold tracking-[-0.03em] text-gray-900">Teams we work with</h2>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {TEAMS.map((t) => (
              <TeamCardView key={t.href} t={t} />
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="font-display text-2xl font-semibold tracking-[-0.03em] text-gray-900">What we do for your site</h2>
        <p className="mt-2 max-w-2xl text-gray-600">Every service runs on the same weekly loop, and every step is visible in your dashboard.</p>
        <ul className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {SERVICES.map((s) => (
            <li key={s.title} className="rounded-xl border border-gray-200 bg-white p-6">
              <CheckIcon className="size-5 text-brand-600" aria-hidden />
              <h3 className="mt-3 font-semibold text-gray-900">{s.title}</h3>
              <p className="mt-2 text-sm text-gray-600">{s.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section id="contact" className="mx-auto max-w-6xl px-4 py-16 text-center">
        <h2 className="font-display text-3xl font-semibold tracking-[-0.03em] text-gray-900">Talk to us about your site</h2>
        <p className="mx-auto mt-3 max-w-xl text-gray-600">Book a call to see what AgenticSEO would do for your business, or send us a message and we reply by email.</p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          {BOOKING_URL ? (
            <BookingButton url={BOOKING_URL} withIcon={false} className="bg-brand-600 px-5 text-white hover:bg-brand-700" />
          ) : (
            <Button asChild size="lg" className="bg-brand-600 px-5 text-white hover:bg-brand-700">
              <Link href="/support">Book a call</Link>
            </Button>
          )}
          <ContactDialog />
        </div>
      </section>
    </main>
  );
}
