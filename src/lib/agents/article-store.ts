import "server-only";
import { eq } from "drizzle-orm";
import { schema } from "@/db";
import type { AgentContext } from "./context";

export async function getArticle(ctx: AgentContext, id: string) {
  const [a] = await ctx.db.select().from(schema.articles).where(eq(schema.articles.id, id)).limit(1);
  return a;
}
