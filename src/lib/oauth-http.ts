import "server-only";
import { OAuthError } from "./oauth";

/** Open CORS for public OAuth metadata and token endpoints: they carry no cookies, and browser-based MCP clients need them. */
export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, MCP-Protocol-Version",
};

export function json(body: unknown, status = 200, extra: Record<string, string> = {}) {
  return Response.json(body, { status, headers: { ...CORS_HEADERS, "Cache-Control": "no-store", ...extra } });
}

/** Turns a thrown OAuthError into the JSON error the spec asks for. Anything else becomes a generic server error. */
export function oauthErrorResponse(err: unknown) {
  if (err instanceof OAuthError) return json(err.toJSON(), err.code === "invalid_client" ? 401 : 400);
  console.error("[oauth]", err);
  return json({ error: "server_error", error_description: "Something went wrong. Try again." }, 500);
}

export function preflight() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}
