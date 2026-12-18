// Clears the stored brief on tickets that are not published yet, so the next run writes a new one
// with the current rules. Published and cancelled tickets keep their briefs.
// Dry run by default: npm run briefs:clear
// Apply:              npm run briefs:clear -- --apply
import { inArray, notInArray, sql, and } from "drizzle-orm";
import { getDb, schema } from "../src/db";

const KEEP_STATUSES = ["published", "cancelled", "publishing"] as const;

async function main() {
  const apply = process.argv.includes("--apply");
  const db = await getDb();
  const rows = await db
    .select({ id: schema.tickets.id, number: schema.tickets.number, status: schema.tickets.status })
    .from(schema.tickets)
    .where(and(notInArray(schema.tickets.status, [...KEEP_STATUSES]), sql`${schema.tickets.brief} <> ''`));

  const byStatus: Record<string, number> = {};
  for (const r of rows) byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
  console.log(`Tickets with a stored brief that is not published: ${rows.length}`, byStatus);

  if (!apply) {
    console.log("Dry run. Nothing changed. Run with --apply to clear these briefs.");
    process.exit(0);
  }
  if (rows.length) {
    await db
      .update(schema.tickets)
      .set({ brief: "" })
      .where(inArray(schema.tickets.id, rows.map((r) => r.id)));
  }
  console.log(`Cleared ${rows.length} brief(s). Each one is rewritten on the next run of that ticket.`);
  process.exit(0);
}

main().catch((e) => {
  console.error("CLEAR BRIEFS FAILED:", e);
  process.exit(1);
});
