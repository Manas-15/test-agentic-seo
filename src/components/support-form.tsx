"use client";

import { useActionState } from "react";
import { submitSupportAction, type SupportState } from "@/app/(marketing)/support/actions";
import { buttonClass, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/forms";
import { RecaptchaNotice, useCaptchaSubmit } from "@/components/recaptcha";

const area = "mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm";

/** Contact support form. Creates a ticket; the reply comes by email. `initialKind` preselects the type (for example feedback). */
export function SupportForm({
  initialKind = "support",
  defaultName,
  defaultEmail,
  onCancel,
}: {
  initialKind?: "support" | "feedback" | "feature_request";
  defaultName?: string;
  defaultEmail?: string;
  /** When set, a Cancel button sits next to Send (for the form in a window). */
  onCancel?: () => void;
}) {
  const [state, action, pending] = useActionState<SupportState, FormData>(submitSupportAction, null);
  const { onSubmit, busy } = useCaptchaSubmit("support", action);
  if (state?.ok)
    return (
      <div className="space-y-4">
        <p className="rounded-md bg-emerald-50 p-4 text-sm text-emerald-800">{state.message}</p>
        {onCancel && (
          <div className="flex justify-end">
            <button type="button" onClick={onCancel} className={buttonClass("secondary")}>
              Close
            </button>
          </div>
        )}
      </div>
    );
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">What is this about?</legend>
        <div className="flex flex-wrap gap-3 text-sm">
          {[
            { v: "support", l: "A problem or question" },
            { v: "feedback", l: "Feedback on the product" },
            { v: "feature_request", l: "A feature I would like" },
          ].map((o) => (
            <label key={o.v} className="flex items-center gap-2">
              <input type="radio" name="kind" value={o.v} defaultChecked={o.v === initialKind} />
              {o.l}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Your name">
          <Input name="name" required autoComplete="name" defaultValue={defaultName} />
        </Field>
        <Field label="Email">
          <Input name="email" type="email" required autoComplete="email" defaultValue={defaultEmail} />
        </Field>
      </div>
      <Field label="Subject">
        <Input name="subject" required placeholder="Publishing fails" />
      </Field>
      <label className="block text-sm font-medium">
        What happened?
        <textarea name="message" required rows={7} className={area} placeholder="Tell us what you tried, what you expected, and what happened instead." />
      </label>
      {state?.message && !state.ok && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{state.message}</p>}
      <div className="flex items-center justify-end gap-2">
        {onCancel && (
          <button type="button" onClick={onCancel} className={buttonClass("secondary")}>
            Cancel
          </button>
        )}
        <SubmitButton pending={pending || busy}>Send to support</SubmitButton>
      </div>
      <RecaptchaNotice />
    </form>
  );
}
