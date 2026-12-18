import "server-only";
import { appUrl } from "@/lib/publishers/render";

// "Connect with Google" for one site: Search Console and GA4 read-only access, kept as a refresh token.
// Uses the same Google client as sign-in (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET). The redirect URI
// below must be added to that client in Google Cloud.

export const GOOGLE_CONNECT_STATE_COOKIE = "aseo_google_connect";

const SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/webmasters.readonly",
  "https://www.googleapis.com/auth/analytics.readonly",
];

export function googleConnectRedirectUri() {
  return `${appUrl()}/api/integrations/google/callback`;
}

export function googleConnectUrl(state: string) {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: googleConnectRedirectUri(),
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    // Asks for consent every time so Google always returns a refresh token.
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

/** Trades the code from Google for a refresh token and the connected account's email. */
export async function googleConnectFromCode(code: string): Promise<{ refreshToken: string; email: string }> {
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: googleConnectRedirectUri(),
      grant_type: "authorization_code",
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!tokenRes.ok) {
    console.error("[google-connect] token exchange failed", tokenRes.status, (await tokenRes.text()).slice(0, 300));
    throw new Error("Google did not connect. Try again.");
  }
  const tokens = (await tokenRes.json()) as { access_token: string; refresh_token?: string };
  if (!tokens.refresh_token)
    throw new Error("Google did not give long-term access. Remove this app at myaccount.google.com/permissions, then connect again.");

  const infoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { authorization: `Bearer ${tokens.access_token}` },
    signal: AbortSignal.timeout(10_000),
  });
  const info = infoRes.ok ? ((await infoRes.json()) as { email?: string }) : {};
  return { refreshToken: tokens.refresh_token, email: (info.email ?? "").toLowerCase() };
}
