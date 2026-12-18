import { registerClient } from "@/lib/oauth";
import { json, oauthErrorResponse, preflight } from "@/lib/oauth-http";

// RFC 7591: an agent registers itself once, then uses the returned client_id in the authorization step.
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ error: "invalid_client_metadata", error_description: "Send the registration as JSON." }, 400);
  }
  try {
    return json(await registerClient(body), 201);
  } catch (err) {
    return oauthErrorResponse(err);
  }
}

export async function OPTIONS() {
  return preflight();
}
