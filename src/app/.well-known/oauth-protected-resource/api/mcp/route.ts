import { appUrl } from "@/lib/publishers/render";
import { json, preflight } from "@/lib/oauth-http";
import { mcpResourceMetadata } from "@/lib/oauth-metadata";

// Same document, for clients that look up the metadata next to the resource path.
export async function GET() {
  return json(mcpResourceMetadata(appUrl()));
}

export async function OPTIONS() {
  return preflight();
}
