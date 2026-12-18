"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { DEFAULT_HEIGHT, DEFAULT_REL, DEFAULT_WIDTH, REL_OPTIONS, isInlineSvg } from "@/lib/featured/defaults";
import { isWebUrl } from "@/lib/featured/store";

export type SaveState = { error?: string; ok?: boolean } | null;

function refresh() {
  revalidatePath("/", "layout");
  revalidatePath("/admin/featured-on");
  revalidatePath("/api/featured-on");
}

function size(fd: FormData, key: string, fallback: number): number {
  const n = Math.round(Number(String(fd.get(key) ?? "").trim()));
  return Number.isFinite(n) && n > 0 && n <= 2000 ? n : fallback;
}

/** Create or update a badge. */
export async function saveBadgeAction(_prev: SaveState, fd: FormData): Promise<SaveState> {
  await requireAdmin();
  const text = (k: string) => String(fd.get(k) ?? "").trim();
  const name = text("name");
  const href = text("href");
  const imgSrc = text("imgSrc");
  if (!name) return { error: "Enter a name or title." };
  if (!isInlineSvg(imgSrc) && !isWebUrl(imgSrc)) return { error: "Paste inline <svg>…</svg> markup or a full image address starting with https://" };
  if (!isWebUrl(href)) return { error: "The web URL must be a full address starting with https://" };
  const rel = text("rel");
  const values = {
    name,
    href,
    imgSrc,
    alt: name,
    rel: REL_OPTIONS.some((o) => o.value === rel) ? rel : DEFAULT_REL,
    width: size(fd, "width", DEFAULT_WIDTH),
    height: size(fd, "height", DEFAULT_HEIGHT),
    position: Math.max(0, Math.round(Number(text("position")) || 0)),
    active: fd.get("active") === "on",
    updatedAt: new Date(),
  };
  const db = await getDb();
  const id = text("id");
  if (id) {
    const updated = await db.update(schema.featuredOn).set(values).where(eq(schema.featuredOn.id, id)).returning({ id: schema.featuredOn.id });
    if (updated.length === 0) return { error: "This badge no longer exists." };
  } else {
    await db.insert(schema.featuredOn).values(values);
  }
  refresh();
  return { ok: true };
}

/** Show or hide a badge on the site without deleting it. */
export async function setBadgeActiveAction(id: string, active: boolean) {
  await requireAdmin();
  const db = await getDb();
  await db.update(schema.featuredOn).set({ active, updatedAt: new Date() }).where(eq(schema.featuredOn.id, id));
  refresh();
}

export async function deleteBadgeAction(id: string) {
  await requireAdmin();
  const db = await getDb();
  await db.delete(schema.featuredOn).where(eq(schema.featuredOn.id, id));
  refresh();
}
