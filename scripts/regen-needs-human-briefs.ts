// Writes a new brief for every ticket in "Needs human", using the current rules.
// Dry run by default: npm run briefs:regen-human
// Apply (calls the AI once per ticket):  npm run briefs:regen-human -- --apply
import { eq } from "drizzle-orm";
import { getDb, schema } from "../src/db";
import { buildContext } from "../src/lib/agents/context";
import { ensureBrief } from "../src/lib/agents/pipeline";

async function main() {
  const apply = process.argv.includes("--apply");
  const db = await getDb();
  const tickets = await db.select().from(schema.tickets).where(eq(schema.tickets.status, "needs_human"));
  console.log(`Needs-human tickets: ${tickets.length}`);
  for (const t of tickets) {
    console.log(`  #${t.number} ${t.title} (brief now: ${t.brief.trim() ? "present" : "empty"})`);
  }
  if (!apply) {
    console.log("Dry run. Nothing changed. Run with --apply to write a new brief for each.");
    process.exit(0);
  }
  for (const t of tickets) {
    const [site] = await db.select().from(schema.sites).where(eq(schema.sites.id, t.siteId));
    const ctx = buildContext(db, site, (m) => console.log(`  [#${t.number}] ${m}`), { jobType: "pipeline", ticketId: t.id });
    await ensureBrief(ctx, { ...t, brief: "" });
    const [after] = await db.select({ brief: schema.tickets.brief }).from(schema.tickets).where(eq(schema.tickets.id, t.id));
    console.log(`#${t.number}: brief ${after.brief.trim() ? `written (${after.brief.length} chars)` : "NOT written"}`);
  }
  process.exit(0);
}

main().catch((e) => {
  console.error("REGEN BRIEFS FAILED:", e);
  process.exit(1);
});
