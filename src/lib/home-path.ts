
import { getDb, schema } from "@/db";
import { siteAccess } from "@/lib/members";

/** Where a signed-in person lands: their first site (oldest first), or the sites list if they have none. */
export async function homePath(userId: string): Promise<string> {
  const db = await getDb();
  const [first] = await db
    .select({ id: schema.sites.id })
    .from(schema.sites)
    .where(siteAccess(userId))
    .orderBy(schema.sites.createdAt)
    .limit(1);
  return first ? `/sites/${first.id}` : "/sites";
}
