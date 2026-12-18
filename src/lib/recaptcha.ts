import "server-only";

/** True when reCAPTCHA keys are set. Without keys (local development) the check is skipped. */
export function recaptchaEnabled() {
  return Boolean(process.env.RECAPTCHA_SECRET_KEY && process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY);
}

const MIN_SCORE = Number(process.env.RECAPTCHA_MIN_SCORE || 0.5);

/**
 * Verifies a Google reCAPTCHA v3 token. Returns an error message for the user, or null when the request may go on.
 * The action must match the one the page asked for, so a token from one form cannot be reused on another.
 */
export async function verifyRecaptcha(token: FormDataEntryValue | string | null | undefined, action: string): Promise<string | null> {
  if (!recaptchaEnabled()) return null;
  if (typeof token !== "string" || !token) return "The security check did not load. Reload the page and try again.";
  try {
    const res = await fetch("https://www.google.com/recaptcha/api/siteverify", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret: process.env.RECAPTCHA_SECRET_KEY!, response: token }),
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await res.json()) as { success: boolean; score?: number; action?: string; "error-codes"?: string[] };
    if (!data.success) {
      const codes = data["error-codes"] ?? [];
      if (codes.includes("timeout-or-duplicate")) return "The security check expired. Try again.";
      console.error("[recaptcha] verification failed", codes);
      return "The security check failed. Reload the page and try again.";
    }
    if (data.action && data.action !== action) return "The security check failed. Reload the page and try again.";
    if ((data.score ?? 1) < MIN_SCORE) return "Our security check thinks this may be automated. Wait a moment and try again.";
    return null;
  } catch (e) {
    // If Google cannot be reached, do not lock everyone out; log it so it can be looked at.
    console.error("[recaptcha] could not reach Google", e);
    return null;
  }
}
