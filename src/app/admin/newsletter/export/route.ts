import { asc, isNotNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";

/** Admin-only CSV of confirmed subscribers. Unconfirmed addresses are left out, so the list is safe to send to. */
export async function GET() {
  await requireAdmin();
  const db = await getDb();
  const rows = await db
    .select({ email: schema.newsletterSubscribers.email, confirmedAt: schema.newsletterSubscribers.confirmedAt })
    .from(schema.newsletterSubscribers)
    .where(isNotNull(schema.newsletterSubscribers.confirmedAt))
    .orderBy(asc(schema.newsletterSubscribers.confirmedAt));
  const lines = ["email,confirmed_at", ...rows.map((r) => `${r.email},${(r.confirmedAt as Date).toISOString()}`)];
  return new Response(lines.join("\r\n") + "\r\n", {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="newsletter-subscribers.csv"',
      "cache-control": "no-store",
    },
  });
}
