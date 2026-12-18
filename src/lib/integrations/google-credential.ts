import type { SiteSecrets } from "@/lib/site-config";

/** Marks a credential string that holds a refresh token from "Connect with Google" (not a service account key). */
export const OAUTH_CREDENTIAL_TYPE = "oauth_refresh_token";

/**
 * The Google credential every Search Console and GA4 call uses. A site can have both kinds:
 * "Connect with Google" wins when present, otherwise the service account key is used.
 */
export function googleCredential(secrets: SiteSecrets): string | undefined {
  if (secrets.googleOAuth?.refreshToken)
    return JSON.stringify({ type: OAUTH_CREDENTIAL_TYPE, refresh_token: secrets.googleOAuth.refreshToken });
  return secrets.gscServiceAccountJson || undefined;
}

/** The Google account the site uses: the connected Google email, or the service account email. */
export function googleAccountEmail(secrets: SiteSecrets): string {
  if (secrets.googleOAuth?.refreshToken) return secrets.googleOAuth.email;
  try {
    return secrets.gscServiceAccountJson ? String(JSON.parse(secrets.gscServiceAccountJson).client_email ?? "") : "";
  } catch {
    return "";
  }
}
