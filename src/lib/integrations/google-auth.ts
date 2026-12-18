import "server-only";
import crypto from "node:crypto";
import { OAUTH_CREDENTIAL_TYPE } from "./google-credential";

type ServiceAccount = { client_email: string; private_key: string; token_uri?: string };

const tokenCache = new Map<string, { token: string; exp: number }>();

/**
 * OAuth access token for a Google credential and one scope. The credential is either a service account
 * key (JSON) or a "Connect with Google" refresh token (see googleCredential). Cached until it expires.
 */
export async function googleAccessToken(serviceAccountJson: string, scope: string): Promise<string> {
  let sa: ServiceAccount & { type?: string; refresh_token?: string };
  try {
    sa = JSON.parse(serviceAccountJson);
  } catch {
    throw new Error("Google service account JSON is not valid JSON.");
  }
  if (sa.type === OAUTH_CREDENTIAL_TYPE && sa.refresh_token) return refreshedAccessToken(sa.refresh_token, scope);
  const cacheKey = `${sa.client_email} ${scope}`;
  const cached = tokenCache.get(cacheKey);
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;

  const now = Math.floor(Date.now() / 1000);
  const tokenUri = sa.token_uri || "https://oauth2.googleapis.com/token";
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({
    iss: sa.client_email,
    scope,
    aud: tokenUri,
    iat: now,
    exp: now + 3600,
  })}`;
  const signature = crypto.createSign("RSA-SHA256").update(unsigned).sign(sa.private_key).toString("base64url");
  const res = await fetch(tokenUri, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`,
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    if (body.includes("invalid_grant"))
      throw new Error(
        "Google does not accept this key. The service account or the key may be deleted or disabled. Download a new JSON key in Google Cloud > IAM & Admin > Service Accounts > Keys.",
      );
    throw new Error(`Google auth failed (${res.status}): ${body.slice(0, 300)}`);
  }
  const data = (await res.json()) as { access_token: string; expires_in: number };
  tokenCache.set(cacheKey, { token: data.access_token, exp: Date.now() + data.expires_in * 1000 });
  return data.access_token;
}


async function refreshedAccessToken(refreshToken: string, scope: string): Promise<string> {
  const cacheKey = `oauth ${crypto.createHash("sha256").update(refreshToken).digest("hex")} ${scope}`;
  const cached = tokenCache.get(cacheKey);
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const body = await res.text();
    if (body.includes("invalid_grant"))
      throw new Error("Google access was removed or has expired. Click Connect with Google again in Search Console settings.");
    throw new Error(`Google auth failed (${res.status}): ${body.slice(0, 300)}`);
  }
  const data = (await res.json()) as { access_token: string; expires_in: number };
  tokenCache.set(cacheKey, { token: data.access_token, exp: Date.now() + data.expires_in * 1000 });
  return data.access_token;
}
