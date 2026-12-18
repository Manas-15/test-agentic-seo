"use client";

import Link from "next/link";
import { useActionState } from "react";
import { joinWaitlistAction, type WaitlistState } from "@/app/waitlist/actions";
import { Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/forms";
import { RecaptchaNotice, useCaptchaSubmit } from "@/components/recaptcha";

const area = "mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm";

/** Join the waitlist. Access is approved one person at a time, then they sign in with a code. */
export function WaitlistForm() {
  const [state, action, pending] = useActionState<WaitlistState, FormData>(joinWaitlistAction, null);
  const { onSubmit, busy } = useCaptchaSubmit("waitlist", action);
  if (state?.ok) return <p className="rounded-md bg-emerald-50 p-4 text-sm text-emerald-800">{state.message}</p>;
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <p className="text-sm text-gray-700">AgenticSEO is opening access one account at a time. Join the waitlist and we email you when your turn comes.</p>
      <Field label="Email">
        <Input name="email" type="email" required autoComplete="email" />
      </Field>
      <Field label="Your name (optional)">
        <Input name="name" autoComplete="name" />
      </Field>
      <label className="block text-sm font-medium">
        What would you use it for? (optional)
        <textarea name="note" rows={3} className={area} placeholder="For my SaaS blog and comparison pages." />
      </label>
      {state?.message && !state.ok && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{state.message}</p>}
      <SubmitButton pending={pending || busy}>Join the waitlist</SubmitButton>
      <p className="text-sm text-gray-600">
        Already approved? <Link className="text-brand-700 underline" href="/login">Log in</Link>
      </p>
      <RecaptchaNotice />
    </form>
  );
}
