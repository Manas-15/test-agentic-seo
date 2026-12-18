"use client";

import { useActionState } from "react";
import { subscribeAction, type NewsletterState } from "@/app/newsletter/actions";
import { SubmitButton } from "@/components/forms";
import { RecaptchaNotice, useCaptchaSubmit } from "@/components/recaptcha";

/** Blog newsletter sign-up. Shown in the footer. */
export function NewsletterSignup() {
  const [state, action, pending] = useActionState<NewsletterState, FormData>(subscribeAction, null);
  const { onSubmit, busy } = useCaptchaSubmit("newsletter", action);
  if (state?.ok) return <p className="text-sm text-emerald-700">{state.message}</p>;
  return (
    <form onSubmit={onSubmit} className="space-y-2">
      <p className="text-sm font-semibold text-gray-900">Subscribe to the AgenticSEO newsletter</p>
      <div className="flex gap-2">
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="support@agenticseo.com"
          aria-label="Email for the newsletter"
          className="min-w-0 flex-1 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
        />
        <SubmitButton pending={pending || busy}>Subscribe</SubmitButton>
      </div>
      {state?.message && !state.ok && <p className="text-xs text-red-700">{state.message}</p>}
      <RecaptchaNotice />
    </form>
  );
}
