import { appUrl } from "@/lib/publishers/render";
import { json, preflight } from "@/lib/oauth-http";
import { mcpResourceMetadata } from "@/lib/oauth-metadata";

// RFC 9728: which resource (the MCP endpoint) and which authorization server to use.
export async function GET() {
  return json(mcpResourceMetadata(appUrl()));
}

export async function OPTIONS() {
  return preflight();
}
