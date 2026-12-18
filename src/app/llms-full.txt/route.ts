import { llmsFullTxt } from "@/lib/agent-markdown";

// Every public guide and recent blog post in one markdown file, for agents that ingest a whole corpus at once.
export const revalidate = 3600;

export async function GET() {
  return new Response(await llmsFullTxt(), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
