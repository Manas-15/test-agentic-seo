"use client";

import { useActionState } from "react";
import type { CrawlerState } from "@/app/(marketing)/tools/ai-crawler-check/actions";
import { checkCrawlersAction } from "@/app/(marketing)/tools/ai-crawler-check/actions";

const STATUS = {
  allowed: { label: "Allowed", className: "bg-emerald-50 text-emerald-700" },
  partly: { label: "Partly blocked", className: "bg-amber-50 text-amber-800" },
  blocked: { label: "Blocked", className: "bg-red-50 text-red-700" },
} as const;

/** Form and results for the AI crawler checker. */
export function CrawlerCheckForm() {
  const [state, action, pending] = useActionState<CrawlerState, FormData>(checkCrawlersAction, null);
  const r = state?.result;

  return (
    <div className="space-y-8">
      <form action={action} className="flex flex-col gap-3 sm:flex-row">
        <label className="block flex-1 text-sm font-medium">
          Your website
          <input
            name="site"
            required
            placeholder="example.com"
            className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
          />
        </label>
        <button
          type="submit"
          disabled={pending}
          className="self-end rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
        >
          {pending ? "Checking..." : "Check my site"}
        </button>
      </form>

      {state?.error && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}

      {r && (
        <div className="space-y-4">
          <p className="text-sm text-gray-700">
            {r.hasFile ? (
              <>
                Checked the rules at <span className="font-medium">{r.origin}/robots.txt</span>.
              </>
            ) : (
              <>
                {r.origin} has no robots.txt file, so no crawler is blocked by rules. Your site may still block crawlers in other ways.
              </>
            )}
          </p>
          <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200 bg-white">
            {r.verdicts.map((v) => (
              <li key={v.agent} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <div>
                  <div className="text-sm font-medium text-gray-900">
                    {v.agent} <span className="font-normal text-gray-500">({v.owner})</span>
                  </div>
                  <div className="text-xs text-gray-600">{v.purpose}</div>
                </div>
                <span className={`inline-flex w-fit shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS[v.status].className}`}>
                  {STATUS[v.status].label}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-gray-500">
            This checks robots.txt only. Each company publishes its own crawler notes, and a block here can be changed in the same file.
          </p>
        </div>
      )}
    </div>
  );
}
