import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { authenticateApiToken, parseBearer } from "@/lib/api-tokens";
import { authenticateAccessToken } from "@/lib/oauth";
import { createMcpServer, type McpUser } from "@/lib/mcp/server";
import { appUrl } from "@/lib/publishers/render";

// Each request authenticates on its own, so the route is never cached.
export const dynamic = "force-dynamic";

// MCP over Streamable HTTP, stateless. Two ways in, same tools:
// - Personal API token (headless): claude mcp add --transport http agenticseo <APP_URL>/api/mcp --header "Authorization: Bearer <token>"
// - OAuth access token (interactive login, refreshed automatically): claude mcp add --transport http agenticseo <APP_URL>/api/mcp

function unauthorized(message: string): Response {
  return Response.json(
    { jsonrpc: "2.0", error: { code: -32001, message }, id: null },
    {
      status: 401,
      headers: {
        "WWW-Authenticate": `Bearer realm="agenticseo", resource_metadata="${appUrl()}/.well-known/oauth-protected-resource", scope="mcp:read mcp:write"`,
      },
    },
  );
}

async function authenticate(token: string): Promise<McpUser | null> {
  if (token.startsWith("aseo_oat_")) return authenticateAccessToken(token);
  return authenticateApiToken(token);
}

async function handle(request: Request): Promise<Response> {
  const token = parseBearer(request.headers.get("authorization"));
  if (!token) return unauthorized("Missing or malformed token. Send Authorization: Bearer <token>, or sign in with OAuth.");

  const user = await authenticate(token);
  if (!user) return unauthorized("Invalid, expired, revoked, or disabled token.");

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  const server = createMcpServer(user);
  await server.connect(transport);
  return transport.handleRequest(request);
}

export async function POST(request: Request) {
  return handle(request);
}

// Stateless mode has no server-initiated stream and no sessions to end. Answering 405 tells clients not to open one.
// (Left to the transport, a GET would hold a connection open until the function times out.)
const methodNotAllowed = () => new Response(null, { status: 405, headers: { Allow: "POST" } });
export function GET() {
  return methodNotAllowed();
}

export function DELETE() {
  return methodNotAllowed();
}
