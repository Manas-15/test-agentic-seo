import { appUrl } from "@/lib/publishers/render";
import { json, preflight } from "@/lib/oauth-http";
import { authorizationServerMetadata } from "@/lib/oauth-metadata";

// RFC 8414: where the authorize, token and registration endpoints are.
export async function GET() {
  return json(authorizationServerMetadata(appUrl()));
}

export async function OPTIONS() {
  return preflight();
}
