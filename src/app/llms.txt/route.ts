import { llmsTxt } from "@/lib/agent-markdown";

// Index of the public docs and blog for AI agents (https://llmstxt.org).
export const revalidate = 3600;

export async function GET() {
  return new Response(await llmsTxt(), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
