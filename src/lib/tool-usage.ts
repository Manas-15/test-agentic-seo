import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";

// Free tool cap: uses per visitor per UTC day. The count lives in Postgres so it survives restarts and works on every instance.
export const AI_VISIBILITY_DAILY_LIMIT = 3;
// Set AI_VISIBILITY_UNLIMITED=true in a local env file to lift the cap, for development only.
export const AI_VISIBILITY_UNLIMITED = process.env.AI_VISIBILITY_UNLIMITED === "true";

/** Stable, anonymous key for this visitor on this tool today. Only a hash of the IP is stored. */
export async function visitorKey(tool: string, now = new Date()): Promise<string> {
  const h = await headers();
  const ip = (h.get("cf-connecting-ip") || h.get("x-real-ip") || (h.get("x-forwarded-for") ?? "").split(",")[0] || "unknown").trim();
  const day = now.toISOString().slice(0, 10);
  const hash = createHash("sha256").update(`${tool}|${day}|${ip}`).digest("hex");
  return `${tool}:${day}:${hash}`;
}

/** Stable, anonymous id for this visitor (a hash of the IP, never the IP). Used to tell repeat visitors apart across days. */
export async function visitorHash(): Promise<string> {
  const h = await headers();
  const ip = (h.get("cf-connecting-ip") || h.get("x-real-ip") || (h.get("x-forwarded-for") ?? "").split(",")[0] || "unknown").trim();
  return createHash("sha256").update(`visitor|${ip}`).digest("hex");
}

/** Uses left today for this visitor. */
export async function usesRemaining(key: string, limit: number): Promise<number> {
  const db = await getDb();
  const [row] = await db.select({ count: schema.toolUsage.count }).from(schema.toolUsage).where(eq(schema.toolUsage.key, key));
  return Math.max(0, limit - (row?.count ?? 0));
}

/** Counts one successful use. Call only after the check has worked, so a bad address does not use up a try. */
export async function recordUse(key: string): Promise<void> {
  const db = await getDb();
  await db
    .insert(schema.toolUsage)
    .values({ key, count: 1 })
    .onConflictDoUpdate({ target: schema.toolUsage.key, set: { count: sql`${schema.toolUsage.count} + 1`, updatedAt: new Date() } });
}
