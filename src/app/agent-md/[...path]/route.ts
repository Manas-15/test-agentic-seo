import { agentPageFor, renderAgentPage } from "@/lib/agent-markdown";

// Serves the markdown version of a docs or blog page. The proxy rewrites /docs/... .md and Accept: text/markdown
// requests here, so the public URL stays the same.
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const page = await agentPageFor(`/${path.join("/")}`);
  if (!page) return new Response("Not found\n", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", Vary: "Accept" } });
  return new Response(renderAgentPage(page), { headers: { "Content-Type": "text/markdown; charset=utf-8", Vary: "Accept" } });
}
