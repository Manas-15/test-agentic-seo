import "server-only";
import { appUrl } from "@/lib/publishers/render";

// "Continue with Google": one tap to sign up or log in, with the Google account's verified email.
// Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to turn it on. Without them the button is not shown.

export const GOOGLE_STATE_COOKIE = "aseo_google_oauth";

export function googleSignInEnabled() {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
  );
}

export function googleRedirectUri() {
  return `${appUrl()}/api/auth/google/callback`;
}

export function googleAuthorizeUrl(state: string) {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: googleRedirectUri(),
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

export type GoogleProfile = { email: string; name: string };

/** Exchanges the code Google sent back for the signed-in person's verified email and name. */
export async function googleProfileFromCode(
  code: string,
): Promise<GoogleProfile> {
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: googleRedirectUri(),
      grant_type: "authorization_code",
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!tokenRes.ok) {
    console.error(
      "[google-signin] token exchange failed",
      tokenRes.status,
      (await tokenRes.text()).slice(0, 300),
    );
    throw new Error("Google sign-in did not finish. Try again.");
  }
  const { access_token } = (await tokenRes.json()) as { access_token: string };

  const infoRes = await fetch(
    "https://openidconnect.googleapis.com/v1/userinfo",
    {
      headers: { authorization: `Bearer ${access_token}` },
      signal: AbortSignal.timeout(10_000),
    },
  );
  if (!infoRes.ok) throw new Error("Google sign-in did not finish. Try again.");
  const info = (await infoRes.json()) as {
    email?: string;
    email_verified?: boolean;
    name?: string;
  };
  if (!info.email || info.email_verified !== true)
    throw new Error(
      "Your Google account has no verified email. Use the email code instead.",
    );
  return {
    email: info.email.toLowerCase(),
    name: (info.name ?? "").trim().slice(0, 80),
  };
}

/** The public OAuth client ID, for the One Tap prompt in the browser. Undefined when sign-in is off. */
export function googleClientId() {
  return googleSignInEnabled() ? process.env.GOOGLE_CLIENT_ID : undefined;
}

/**
 * Checks a Google ID token (from Google One Tap) and returns the verified person.
 * Google's tokeninfo endpoint checks the signature and expiry; we check that the token was issued
 * for this app and by Google, and that the email is verified.
 */
export async function googleProfileFromIdToken(
  idToken: string,
): Promise<GoogleProfile> {
  const res = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
    { signal: AbortSignal.timeout(10_000) },
  );
  if (!res.ok) throw new Error("Google sign-in did not finish. Try again.");
  const info = (await res.json()) as {
    aud?: string;
    iss?: string;
    email?: string;
    email_verified?: string | boolean;
    name?: string;
  };
  if (
    info.aud !== process.env.GOOGLE_CLIENT_ID ||
    (info.iss !== "https://accounts.google.com" && info.iss !== "accounts.google.com")
  )
    throw new Error("Google sign-in did not finish. Try again.");
  // tokeninfo returns this claim as a string.
  if (!info.email || String(info.email_verified) !== "true")
    throw new Error(
      "Your Google account has no verified email. Use the email code instead.",
    );
  return {
    email: info.email.toLowerCase(),
    name: (info.name ?? "").trim().slice(0, 80),
  };
}
