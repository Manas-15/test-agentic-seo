"use client";

import Link from "next/link";
import { MailIcon } from "lucide-react";
import { useActionState, useState } from "react";
import {
  requestLoginCodeAction,
  verifyLoginCodeAction,
  type CodeState,
} from "@/app/auth/actions";
import { Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/forms";
import { RecaptchaNotice, useCaptchaSubmit } from "@/components/recaptcha";
import { GoogleOneTap } from "@/components/google-one-tap";

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="size-5">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.930-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** Email a six-digit code, then enter it. No password. Same flow for log in and sign up. */
export function PasswordlessAuth({
  mode,
  google = false,
  googleClientId,
  error,
  next,
  inviteEmail,
}: {
  mode: "login" | "signup";
  google?: boolean;
  /** Set on log in to show Google One Tap on the page. */
  googleClientId?: string;
  error?: string;
  /** Where to go after signing in, e.g. back to an OAuth consent screen. Checked again on the server. */
  next?: string;
  /** Set from an approval link: the email is pre-filled and fixed. */
  inviteEmail?: string;
}) {
  const [requestState, requestAction, requestPending] = useActionState<
    CodeState,
    FormData
  >(requestLoginCodeAction, null);
  const [verifyState, verifyAction, verifyPending] = useActionState<
    CodeState,
    FormData
  >(verifyLoginCodeAction, null);
  // A code screen the person backed out of. A newer code (a new request) shows again.
  const [dismissed, setDismissed] = useState<CodeState>(null);
  const request = useCaptchaSubmit("login_code", requestAction);
  const verify = useCaptchaSubmit("login_verify", verifyAction);

  const current = verifyState ?? requestState;
  const sent = requestState?.step === "verify" ? requestState : null;
  const step =
    current?.step === "verify" && current !== dismissed ? current : null;

  if (current?.step === "waitlisted") {
    return (
      <div className="text-center">
        <span className="inline-block rounded-full bg-brand-100 px-3 py-1 text-sm font-medium text-brand-800">You are on the list</span>
        {current.position && <p className="my-4 font-serif text-6xl">#{current.position}</p>}
        <p className="text-sm text-gray-700">
          We let people in a few at a time. When your spot comes up, we email you a link to create your account.
        </p>
        <p className="mt-4 text-sm text-gray-600">
          Already approved? <Link className="text-brand-700 underline" href="/login">Log in</Link>
        </p>
      </div>
    );
  }

  // Sign-up without an invite is the waitlist: work email, name and company, no Google.
  if (!step && mode === "signup" && !inviteEmail) {
    const field = "mt-1 w-full rounded-full border-0 bg-[#f5efe6] px-5 py-3 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500";
    const label = "block text-sm font-medium text-gray-900";
    return (
      <form onSubmit={request.onSubmit} className="space-y-5">
        <input type="hidden" name="mode" value={mode} />
        <div>
          <h2 className="font-serif text-2xl font-semibold">Save your spot</h2>
          <p className="text-sm text-gray-600">It takes ten seconds. We only email you about your invite.</p>
        </div>
        <label className={label}>
          Work email
          <input name="email" type="email" required autoComplete="email" placeholder="you@company.com" className={field} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={label}>
            Name <span className="font-normal text-gray-500">(optional)</span>
            <input name="name" autoComplete="name" className={field} />
          </label>
          <label className={label}>
            Company <span className="font-normal text-gray-500">(optional)</span>
            <input name="company" autoComplete="organization" className={field} />
          </label>
        </div>
        {requestState?.step === "email" && requestState.message && (
          <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{requestState.message}</p>
        )}
        <button
          type="submit"
          disabled={requestPending || request.busy}
          className="w-full rounded-full bg-brand-600 py-3 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
        >
          {requestPending || request.busy ? "Working..." : "Join the waitlist"}
        </button>
        <p className="text-center text-xs text-gray-500">
          Already approved? <Link className="underline" href="/login">Log in</Link>
        </p>
        <p className="text-center text-xs text-gray-500">
          See the <Link className="underline" href="/legal/privacy">privacy policy</Link>.
        </p>
        <RecaptchaNotice />
      </form>
    );
  }

  if (!step) {
    return (
      <div className="space-y-4">
        {mode === "signup" && !inviteEmail && (
          <div>
            <h2 className="text-lg font-semibold">Save your spot</h2>
            <p className="text-sm text-gray-600">It takes ten seconds. We only email you about your invite.</p>
          </div>
        )}
        {mode === "signup" && inviteEmail && <h2 className="text-lg font-semibold">Create your account</h2>}
        {google && (
          <>
            {googleClientId && mode === "login" && <GoogleOneTap clientId={googleClientId} />}
            <a
              href={mode === "login" ? "/api/auth/google?mode=login" : "/api/auth/google"}
              className="flex w-full items-center justify-center gap-3 rounded-md border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-800 hover:bg-gray-50"
            >
              <GoogleMark />
              {mode === "signup"
                ? "Sign up with Google"
                : "Continue with Google"}
            </a>
            <div className="flex items-center gap-3 text-xs uppercase tracking-wide text-gray-400">
              <span className="h-px flex-1 bg-gray-200" />
              or with email
              <span className="h-px flex-1 bg-gray-200" />
            </div>
          </>
        )}
        {error && (
          <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}
        <form onSubmit={request.onSubmit} className="space-y-4">
          <input type="hidden" name="mode" value={mode} />
          <Field label="Email">
            <Input
              name="email"
              type="email"
              required
              autoComplete="email"
              defaultValue={inviteEmail}
              readOnly={Boolean(inviteEmail)}
            />
          </Field>
          {requestState?.step === "email" && requestState.message && (
            <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">
              {requestState.message}{" "}
              {mode === "signup" && requestState.message.includes("already exists") && (
                <Link className="font-medium underline" href="/login">Go to log in</Link>
              )}
            </p>
          )}
          <SubmitButton pending={requestPending || request.busy}>
            <span className="inline-flex items-center gap-2">
              <MailIcon className="size-4" aria-hidden />
              {mode === "signup" && !inviteEmail ? "Join the waitlist" : "Email me a code"}
            </span>
          </SubmitButton>
          <p className="text-sm text-gray-600">
            {mode === "signup" && !inviteEmail ? "Already approved or have an account? " : "We email you a six-digit code. No password needed. "}
            {mode === "signup" && inviteEmail ? "Already have an account? " : mode === "login" ? "New here? " : ""}
            <Link
              className="text-brand-700 underline"
              href={mode === "signup" ? "/login" : "/waitlist"}
            >
              {mode === "signup" ? "Log in" : "Get early access"}
            </Link>
          </p>
          <RecaptchaNotice />
        </form>
      </div>
    );
  }

  return (
    <form onSubmit={verify.onSubmit} className="space-y-4">
      <input type="hidden" name="email" value={step.email} />
      <input type="hidden" name="mode" value={mode} />
      {next &&<input type="hidden" name="next" value={next} />}
      <p className="text-sm text-gray-700">
        We sent a code to <span className="font-medium">{step.email}</span>. It
        works for 15 minutes.
      </p>
      {(sent?.devCode ?? step.devCode) && (
        <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          Development only, no email is set up: your code is{" "}
          <span className="font-mono font-semibold">
            {sent?.devCode ?? step.devCode}
          </span>
        </p>
      )}
      <Field label="Six-digit code">
        <Input
          name="code"
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          autoComplete="one-time-code"
        />
      </Field>
      {step.message && (
        <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">
          {step.message}
        </p>
      )}
      <SubmitButton pending={verifyPending || verify.busy}>
        Sign in
      </SubmitButton>
      <p className="text-sm text-gray-600">
        <button
          type="button"
          className="text-brand-700 underline"
          onClick={() => setDismissed(current)}
        >
          Use a different email or get a new code
        </button>
      </p>
      <RecaptchaNotice />
    </form>
  );
}
