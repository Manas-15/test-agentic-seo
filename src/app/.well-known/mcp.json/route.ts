import { MARKETING_URL, SITE_URL } from "@/lib/company";

// Discovery document for the MCP server. Tools need authentication; this file only says where the server is.
export const dynamic = "force-static";

export function GET() {
  return Response.json({
    name: "agenticseo",
    description: "AgenticSEO tools for sites, articles, tickets and Search Console performance.",
    documentation: `${MARKETING_URL}/skill.md`,
    endpoints: [{ transport: "streamable-http", url: `${SITE_URL}/mcp` }],
    authentication: {
      type: "bearer-or-oauth",
      resource_metadata: `${SITE_URL}/.well-known/oauth-protected-resource`,
    },
  });
}
