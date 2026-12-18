import { exchangeAuthCode, OAuthError, refreshTokens } from "@/lib/oauth";
import { json, oauthErrorResponse, preflight } from "@/lib/oauth-http";

// RFC 6749 token endpoint. Form-encoded requests, public clients only (no client secret), PKCE on every code exchange.
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  if (!form) return oauthErrorResponse(new OAuthError("invalid_request", "Send the request as application/x-www-form-urlencoded."));
  const get = (k: string) => String(form.get(k) ?? "");
  const clientId = get("client_id");

  try {
    switch (get("grant_type")) {
      case "authorization_code":
        return json(
          await exchangeAuthCode({ code: get("code"), clientId, redirectUri: get("redirect_uri"), codeVerifier: get("code_verifier") }),
        );
      case "refresh_token":
        return json(await refreshTokens({ refreshToken: get("refresh_token"), clientId }));
      default:
        throw new OAuthError("unsupported_grant_type", "grant_type must be authorization_code or refresh_token.");
    }
  } catch (err) {
    return oauthErrorResponse(err);
  }
}

export async function OPTIONS() {
  return preflight();
}
