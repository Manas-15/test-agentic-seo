import { sql } from "drizzle-orm";
import { getDb } from "@/db";

// Uptime monitor endpoint (UptimeRobot): 200 when the app and its database answer, 503 otherwise.
// Not cached, so every check hits the database.
export const dynamic = "force-dynamic";

export async function GET() {
  const checkedAt = new Date().toISOString();
  try {
    const db = await getDb();
    await db.execute(sql`select 1`);
    return Response.json({ status: "ok", database: "ok", checkedAt }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[health] database check failed", error);
    return Response.json({ status: "error", database: "error", checkedAt }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
