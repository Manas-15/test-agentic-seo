"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { FormState, ResetRequestState } from "@/app/actions";
import { Field, Input } from "@/components/ui";
import { Message, SubmitButton } from "@/components/forms";
import { RecaptchaNotice, useCaptchaSubmit } from "@/components/recaptcha";

export function ForgotForm({ action }: { action: (s: ResetRequestState, fd: FormData) => Promise<ResetRequestState> }) {
  const [state, formAction, pending] = useActionState(action, null);
  const { onSubmit, busy } = useCaptchaSubmit("password_reset", formAction);
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field label="Email">
        <Input name="email" type="email" required autoComplete="email" />
      </Field>
      <Message state={state} />
      {state?.devLink && (
        <a href={state.devLink} className="block break-all rounded-md bg-brand-50 p-2 text-sm text-brand-800 underline">
          {state.devLink}
        </a>
      )}
      <SubmitButton pending={pending || busy}>Send reset link</SubmitButton>
      <p className="text-sm text-gray-600">
        <Link className="text-brand-700 underline" href="/login">
          Back to log in
        </Link>
      </p>
      <RecaptchaNotice />
    </form>
  );
}

export function ResetForm({ action }: { action: (s: FormState, fd: FormData) => Promise<FormState> }) {
  const [state, formAction] = useActionState(action, null);
  return (
    <form action={formAction} className="space-y-4">
      <Field label="New password" help="8 or more characters.">
        <Input name="password" type="password" required minLength={8} autoComplete="new-password" />
      </Field>
      <Field label="Type it again">
        <Input name="confirm" type="password" required minLength={8} autoComplete="new-password" />
      </Field>
      <Message state={state} />
      <SubmitButton>Set new password</SubmitButton>
    </form>
  );
}
