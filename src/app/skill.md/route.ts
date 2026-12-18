import { skillMarkdown } from "@/lib/agent-markdown";

// Agent skill: how an AI agent should use AgenticSEO and its MCP tools.
export const dynamic = "force-static";

export function GET() {
  return new Response(skillMarkdown(), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
