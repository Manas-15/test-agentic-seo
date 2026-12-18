"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { FormState } from "@/app/actions";
import { Field, Input } from "@/components/ui";
import { Message, SubmitButton } from "@/components/forms";
import { RecaptchaNotice, useCaptchaSubmit } from "@/components/recaptcha";

export function AuthForm({ mode, action }: { mode: "login" | "signup"; action: (s: FormState, fd: FormData) => Promise<FormState> }) {
  const [state, formAction, pending] = useActionState(action, null);
  const { onSubmit, busy } = useCaptchaSubmit(mode, formAction);
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {mode === "signup" && (
        <Field label="Name">
          <Input name="name" required autoComplete="name" />
        </Field>
      )}
      <Field label="Email">
        <Input name="email" type="email" required autoComplete="email" />
      </Field>
      <Field label="Password" help={mode === "signup" ? "8 or more characters." : undefined}>
        <Input name="password" type="password" required minLength={mode === "signup" ? 8 : undefined} autoComplete={mode === "signup" ? "new-password" : "current-password"} />
      </Field>
      {mode === "login" && (
        <Link href="/forgot-password" className="-mt-2 block text-right text-sm text-brand-700 hover:underline">
          Forgot password?
        </Link>
      )}
      <Message state={state} />
      <SubmitButton pending={pending || busy}>{mode === "signup" ? "Create account" : "Log in"}</SubmitButton>
      <p className="text-sm text-gray-600">
        {mode === "signup" ? (
          <>
            Have an account? <Link className="text-brand-700 underline" href="/login">Log in</Link>
          </>
        ) : (
          <>
            New here? <Link className="text-brand-700 underline" href="/waitlist">Create an account</Link>
          </>
        )}
      </p>
      <RecaptchaNotice />
    </form>
  );
}
