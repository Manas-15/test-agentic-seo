"use client";

import { useActionState } from "react";
import { adminLoginAction } from "./actions";
import type { FormState } from "@/app/actions";
import { Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/forms";
import { RecaptchaNotice, useCaptchaSubmit } from "@/components/recaptcha";

export function AdminLoginForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(adminLoginAction, null);
  const submit = useCaptchaSubmit("admin_login", action);
  return (
    <form onSubmit={submit.onSubmit} className="space-y-4">
      <Field label="Email">
        <Input name="email" type="email" required autoComplete="username" />
      </Field>
      <Field label="Password">
        <Input name="password" type="password" required autoComplete="current-password" />
      </Field>
      {state?.message && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{state.message}</p>}
      <SubmitButton pending={pending || submit.busy}>Log in</SubmitButton>
      <RecaptchaNotice />
    </form>
  );
}
