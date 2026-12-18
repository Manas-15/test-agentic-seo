import "server-only";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { imageSrc } from "./defaults";

export { DEFAULT_HEIGHT, DEFAULT_REL, DEFAULT_WIDTH } from "./defaults";

export type FeaturedBadge = { id: string; name: string; href: string; imgSrc: string; alt: string; rel: string; width: number; height: number };

/** Badges shown on the marketing site, in display order. Used by the GET endpoint and the page strip. */
export async function listActiveBadges(): Promise<FeaturedBadge[]> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.featuredOn)
    .where(eq(schema.featuredOn.active, true))
    .orderBy(asc(schema.featuredOn.position), asc(schema.featuredOn.createdAt));
  return rows.map(({ id, name, href, imgSrc, alt, rel, width, height }) => ({ id, name, href, imgSrc: imageSrc(imgSrc), alt: alt || name, rel, width, height }));
}

/** Every badge, active or not, for the admin list. */
export async function listAllBadges() {
  const db = await getDb();
  return db.select().from(schema.featuredOn).orderBy(asc(schema.featuredOn.position), asc(schema.featuredOn.createdAt));
}

export async function getBadge(id: string) {
  const db = await getDb();
  const [row] = await db.select().from(schema.featuredOn).where(eq(schema.featuredOn.id, id)).limit(1);
  return row ?? null;
}

/** Only http(s) links and images are allowed, so a badge can never carry a javascript: address. */
export function isWebUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}
