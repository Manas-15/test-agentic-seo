import "server-only";
import { emailConfigured } from "@/lib/email";
import { SITE_URL } from "@/lib/company";

// Onboarding emails are off unless LIFECYCLE_EMAIL_MODE says otherwise:
//   off  (default) nothing is sent. Sign-ups still get their steps, so the sequence starts once the mode is turned on.
//   log  development: each email is printed to the server console and counted as sent. Nothing leaves the machine.
//   live real sending through the provider in EMAIL_PROVIDER. Needs its API key, EMAIL_FROM and LIFECYCLE_POSTAL_ADDRESS.
export type LifecycleMode = "off" | "log" | "live";

let warned = false;

/** The mode in effect. "live" falls back to "off" (with one warning) when the provider or the postal address is not set. */
export function lifecycleMode(): LifecycleMode {
  const raw = (process.env.LIFECYCLE_EMAIL_MODE ?? "off").trim().toLowerCase();
  if (raw === "log") return "log";
  if (raw !== "live") return "off";
  if (emailConfigured() && postalAddress()) return "live";
  if (!warned) {
    warned = true;
    console.warn("[lifecycle] LIFECYCLE_EMAIL_MODE=live needs a sender (EMAIL_FROM and its API key) and LIFECYCLE_POSTAL_ADDRESS. Sending is off.");
  }
  return "off";
}

/** Postal address in the footer of tips emails. Required before live sending (commercial email needs one). */
export function postalAddress(): string {
  return (process.env.LIFECYCLE_POSTAL_ADDRESS ?? "").trim();
}

/** Absolute URL for an app path such as "/sites". */
export function absoluteUrl(path: string) {
  return `${SITE_URL}${path}`;
}

export const DAY_MS = 86_400_000;
