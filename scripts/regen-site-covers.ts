// Redraws a site's library covers and CTA banners with the site's current logo and colors (read from its favicon).
// Dry run by default: npx tsx scripts/regen-site-covers.ts <siteId>
// Apply:               npx tsx scripts/regen-site-covers.ts <siteId> --apply
import { eq } from "drizzle-orm";
import { getDb, schema } from "../src/db";
import { regenerateSiteCovers } from "../src/lib/blog-cover-store";

async function main() {
  const siteId = process.argv[2];
  const apply = process.argv.includes("--apply");
  if (!siteId) throw new Error("Pass the site id.");
  const db = await getDb();
  const [site] = await db.select().from(schema.sites).where(eq(schema.sites.id, siteId));
  if (!site) throw new Error(`No site ${siteId}`);
  const result = await regenerateSiteCovers(site.id, site.name, site.siteUrl, apply);
  console.log(`${site.name} (${site.siteUrl}): ${result.covers} cover(s), ${result.ctas} CTA banner(s) ${apply ? "redrawn" : "found. Dry run, nothing changed"}`);
  process.exit(0);
}

main().catch((e) => {
  console.error("REGEN COVERS FAILED:", e);
  process.exit(1);
});
