// Shared by the consent page and its action: which authorization request fields exist, and how they go into a URL.
export const AUTHORIZE_FIELDS = [
  "response_type",
  "client_id",
  "redirect_uri",
  "scope",
  "state",
  "code_challenge",
  "code_challenge_method",
  "resource",
] as const;

export function authorizeQuery(params: Record<string, string | undefined>) {
  const q = new URLSearchParams();
  for (const k of AUTHORIZE_FIELDS) if (params[k]) q.set(k, params[k]!);
  return q.toString();
}
