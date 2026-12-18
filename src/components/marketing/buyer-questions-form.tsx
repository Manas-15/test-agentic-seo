"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { QuestionsState } from "@/app/(marketing)/tools/buyer-questions/actions";
import { findBuyerQuestionsAction } from "@/app/(marketing)/tools/buyer-questions/actions";

const inputClass = "mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm";

/** Form and results for the free buyer-question finder. */
export function BuyerQuestionsForm() {
  const [state, action, pending] = useActionState<QuestionsState, FormData>(findBuyerQuestionsAction, null);

  return (
    <div className="space-y-8">
      <form action={action} className="space-y-4">
        <label className="block text-sm font-medium">
          What do you sell, and to whom?
          <textarea name="product" required rows={3} className={inputClass} placeholder="Invoicing software for freelance designers who bill by the project." />
        </label>
        <label className="block text-sm font-medium">
          Your website (optional)
          <input name="website" className={inputClass} placeholder="https://example.com" />
        </label>
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
        >
          {pending ? "Finding questions..." : "Find buyer questions"}
        </button>
        <p className="text-xs text-gray-500">Three free runs a day. Nothing is saved.</p>
      </form>

      {state?.error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}

      {state?.questions && (
        <section className="space-y-4">
          <h2 className="text-lg font-semibold">Questions to test</h2>
          <ol className="list-decimal space-y-2 pl-5 text-sm text-gray-800">
            {state.questions.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ol>
          <p className="text-sm text-gray-700">
            Pick five. Ask each one in ChatGPT three times and log whether your brand appears. The{" "}
            <Link className="font-medium text-brand-700 underline" href="/tools/test-kit">
              test kit
            </Link>{" "}
            has the log.
          </p>
        </section>
      )}
    </div>
  );
}
