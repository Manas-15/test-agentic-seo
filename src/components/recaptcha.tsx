"use client";

import Script from "next/script";
import { useState, useTransition, type FormEvent } from "react";

const SITE_KEY = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY ?? "";

type Grecaptcha = { ready(cb: () => void): void; execute(siteKey: string, opts: { action: string }): Promise<string> };

/** Loads Google reCAPTCHA v3 (invisible). Renders nothing when no site key is set. */
export function RecaptchaScript() {
  if (!SITE_KEY) return null;
  return <Script src={`https://www.google.com/recaptcha/api.js?render=${SITE_KEY}`} strategy="afterInteractive" />;
}

let loading: Promise<Grecaptcha | null> | null = null;

/**
 * Returns Google's reCAPTCHA object, adding the script to the page if it is not there yet. The page-level script tag
 * does not always run, so the form loads it itself when it needs a token. Resolves null if it cannot load in time.
 */
function loadRecaptcha(): Promise<Grecaptcha | null> {
  const w = window as unknown as { grecaptcha?: Grecaptcha };
  if (w.grecaptcha?.execute) return Promise.resolve(w.grecaptcha);
  if (!loading) {
    loading = new Promise((resolve) => {
      const existing = document.querySelector<HTMLScriptElement>('script[src*="recaptcha/api.js"]');
      const script = existing ?? document.createElement("script");
      const done = () => {
        if (w.grecaptcha?.execute) resolve(w.grecaptcha);
        else {
          loading = null; // let the next submit try again
          resolve(null);
        }
      };
      script.addEventListener("load", done);
      script.addEventListener("error", done);
      if (!existing) {
        script.src = `https://www.google.com/recaptcha/api.js?render=${SITE_KEY}`;
        script.async = true;
        document.head.appendChild(script);
      }
      setTimeout(done, 10_000);
    });
  }
  return loading;
}

/** Gets a fresh token for one action. Returns "" when reCAPTCHA is off or did not load (the server then decides). */
export async function getRecaptchaToken(action: string): Promise<string> {
  if (!SITE_KEY) return "";
  const g = await loadRecaptcha();
  if (!g) return "";
  return new Promise((resolve) => {
    g.ready(() => {
      g.execute(SITE_KEY, { action })
        .then(resolve)
        .catch(() => resolve(""));
    });
  });
}

/**
 * onSubmit handler for a form bound to a server action: gets a reCAPTCHA token for `captchaAction`,
 * adds it as "recaptchaToken", then calls the action. `busy` covers the token step.
 */
export function useCaptchaSubmit(captchaAction: string, formAction: (fd: FormData) => void) {
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();
  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    const fd = new FormData(form);
    fd.set("recaptchaToken", await getRecaptchaToken(captchaAction));
    setBusy(false);
    startTransition(() => formAction(fd));
  };
  return { onSubmit, busy };
}

/** Google requires this notice when the reCAPTCHA badge is hidden or small. */
export function RecaptchaNotice() {
  if (!SITE_KEY) return null;
  return (
    <p className="text-[11px] leading-snug text-gray-400">
      Protected by reCAPTCHA. The Google{" "}
      <a className="underline" href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">
        Privacy Policy
      </a>{" "}
      and{" "}
      <a className="underline" href="https://policies.google.com/terms" target="_blank" rel="noreferrer">
        Terms of Service
      </a>{" "}
      apply.
    </p>
  );
}
