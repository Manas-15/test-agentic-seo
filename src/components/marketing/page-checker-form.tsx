"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useActionState } from "react";
import type { CheckerState } from "@/app/(marketing)/tools/page-checker/actions";
import { checkPageAction } from "@/app/(marketing)/tools/page-checker/actions";
import { guideFor } from "@/lib/qa/guide";

const inputClass = "mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm";

/** Form and results for the free page checker. Shows each failed check with the steps to fix it. */
export function PageCheckerForm() {
  const [state, action, pending] = useActionState<CheckerState, FormData>(checkPageAction, null);
  const r = state?.result;
  const failed = r ? r.checks.filter((c) => !c.passed) : [];
  const must = failed.filter((c) => c.critical);
  const improve = failed.filter((c) => !c.critical);

  return (
    <div className="space-y-8">
      <form action={action} className="space-y-4">
        <label className="block text-sm font-medium">
          Page title
          <input name="title" required className={inputClass} placeholder="Why ChatGPT doesn't mention my business" />
        </label>
        <label className="block text-sm font-medium">
          Keyword or question the page should answer
          <input name="keyword" required className={inputClass} placeholder="why chatgpt doesn't mention my business" />
          <span className="mt-1 block text-xs font-normal text-gray-500">Use the words a buyer would type.</span>
        </label>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block text-sm font-medium">
            Meta title (optional)
            <input name="metaTitle" className={inputClass} />
          </label>
          <label className="block text-sm font-medium">
            Meta description
            <input name="metaDescription" className={inputClass} />
          </label>
        </div>
        <label className="block text-sm font-medium">
          Page text (Markdown or plain text)
          <textarea name="body" required rows={14} className={`${inputClass} font-mono text-xs`} placeholder="Paste the full article or page text here." />
        </label>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block text-sm font-medium">
            Your website (optional)
            <input name="siteUrl" className={inputClass} placeholder="https://example.com" />
            <span className="mt-1 block text-xs font-normal text-gray-500">Checks that internal links use one domain.</span>
          </label>
          <label className="block text-sm font-medium">
            Conversion page links (optional, one per line)
            <textarea name="ctaUrls" rows={2} className={inputClass} placeholder="https://example.com/signup" />
          </label>
        </div>
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
        >
          {pending ? "Checking..." : "Check my page"}
        </button>
        <p className="text-xs text-gray-500">Nothing is saved. The check runs the code rules only, with no AI call.</p>
      </form>

      {state?.error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}

      {r && (
        <section className="space-y-5">
          <div className={`rounded-md p-4 ${must.length ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-800"}`}>
            <p className="font-semibold">
              {must.length ? `${must.length} must-fix item${must.length === 1 ? "" : "s"} before publishing.` : "No must-fix items. Good."}
            </p>
            <p className="mt-1 text-sm">
              {r.passed} of {r.total} checks passed. {r.wordCount} words, reading grade {r.readingGrade}.
            </p>
          </div>

          {must.map((c) => (
            <FixCard key={c.id} label={c.label} detail={c.detail} id={c.id} tone="must" />
          ))}
          {improve.map((c) => (
            <FixCard key={c.id} label={c.label} detail={c.detail} id={c.id} tone="improve" />
          ))}

          <div className="rounded-md border border-brand-200 bg-brand-50 p-4 text-sm">
            <p className="font-semibold text-brand-900">Want this check every week?</p>
            <p className="mt-1 text-brand-900">
              AgenticSEO runs these checks on every draft, and checks whether ChatGPT and Google name your brand for the questions buyers ask.
            </p>
            <Link href="/signup" className="mt-3 inline-flex items-center gap-1 font-medium text-brand-700 underline">
              Join the waitlist
              <ArrowUpRight className="size-4" aria-hidden />
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}

function FixCard({ id, label, detail, tone }: { id: string; label: string; detail: string; tone: "must" | "improve" }) {
  const guide = guideFor(id);
  return (
    <div className={`rounded-md border p-4 ${tone === "must" ? "border-red-200" : "border-amber-200"}`}>
      <p className="text-sm font-semibold">
        <span className={tone === "must" ? "text-red-700" : "text-amber-700"}>{tone === "must" ? "Must fix: " : "Improve: "}</span>
        {label}
      </p>
      <p className="mt-1 text-sm text-gray-800">{guide.what}</p>
      <p className="mt-1 text-xs text-gray-600">Found: {detail}</p>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-gray-800">
        {guide.steps.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
    </div>
  );
}
