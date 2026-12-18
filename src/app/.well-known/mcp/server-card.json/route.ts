import { MARKETING_URL, SITE_URL } from "@/lib/company";

// MCP server card: where the server is, how to connect and what it offers. Tools need authentication.
export const dynamic = "force-static";

export function GET() {
  return Response.json({
    serverInfo: { name: "agenticseo", version: "1.0.0" },
    description: "AgenticSEO tools for sites, articles, tickets and Search Console performance.",
    documentation: `${MARKETING_URL}/skill.md`,
    transport: { type: "streamable-http", endpoint: `${SITE_URL}/mcp` },
    authentication: {
      type: "bearer-or-oauth",
      resource_metadata: `${SITE_URL}/.well-known/oauth-protected-resource`,
    },
    tools: [
      { name: "list_sites", description: "The user's sites" },
      { name: "list_articles", description: "Articles for a site" },
      { name: "get_article", description: "One article and its content" },
      { name: "list_tickets", description: "The work queue for a site" },
      { name: "create_ticket", description: "Create a task for an article or a site" },
      { name: "update_ticket", description: "Update a task" },
      { name: "set_ticket_status", description: "Change a task's status" },
      { name: "write_article", description: "Queue a ticket for the writer to draft its article" },
      { name: "rewrite_article", description: "Rewrite a draft with its open review notes" },
      { name: "get_search_performance", description: "Search Console clicks, impressions and positions for a site" },
    ],
  });
}
