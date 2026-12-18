import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { ArticleImage } from "@/db/schema";
import { paletteFromColor, renderBlogCover, renderCtaImage, type Brand, type CtaStyle } from "@/lib/blog-cover";
import { getSiteBrand } from "@/lib/site-color";
import { pageHeroScreenshot } from "@/lib/integrations/screenshots";

export const COVER_SOURCE = "generated:blog-cover";
export const CTA_SOURCE = "generated:cta";

function hostOf(siteUrl: string) {
  return siteUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

/** The site's own logo and colors, read from its favicon. Falls back to neutral colors and an initial tile. */
async function brandFor(siteUrl: string): Promise<Brand> {
  const { color, logoPng } = await getSiteBrand(hostOf(siteUrl));
  return { palette: paletteFromColor(color), logoPng };
}

/** Library cover for an article title. Reuses the one already made for that title, otherwise renders and saves a new one. */
export async function ensureBlogCover(siteId: string, siteName: string, siteUrl: string, title: string, category?: string): Promise<ArticleImage> {
  const db = await getDb();
  const alt = `Blog cover: ${title}`.slice(0, 200);
  const [existing] = await db
    .select({ id: schema.assets.id })
    .from(schema.assets)
    .where(and(eq(schema.assets.siteId, siteId), eq(schema.assets.library, true), eq(schema.assets.sourceUrl, COVER_SOURCE), eq(schema.assets.alt, alt)))
    .limit(1);
  if (existing) return { assetId: existing.id, sourceUrl: COVER_SOURCE, alt: title };

  const png = await renderBlogCover({ title, brand: siteName, host: hostOf(siteUrl), category, look: await brandFor(siteUrl) });
  const [asset] = await db
    .insert(schema.assets)
    .values({
      siteId,
      mime: "image/png",
      dataBase64: png.toString("base64"),
      alt,
      description: `Blog cover for "${title}". Use it as the hero image of an article on this topic.`,
      library: true,
      sourceUrl: COVER_SOURCE,
    })
    .returning({ id: schema.assets.id });
  return { assetId: asset.id, sourceUrl: COVER_SOURCE, alt: title };
}

/**
 * The cover a page already has, copied into the library: the image the Page to improve address shows. Reuses the copy already saved.
 * Null when the page is missing, has no picture or the picture cannot be read. The caller then makes a generated cover.
 */
export async function existingPageCover(siteId: string, pageUrl: string, title: string): Promise<ArticleImage | null> {
  const sourceUrl = `page-hero:${pageUrl}`;
  const db = await getDb();
  const [existing] = await db
    .select({ id: schema.assets.id })
    .from(schema.assets)
    .where(and(eq(schema.assets.siteId, siteId), eq(schema.assets.library, true), eq(schema.assets.sourceUrl, sourceUrl)))
    .limit(1);
  if (existing) return { assetId: existing.id, sourceUrl, alt: title };

  // The picture the reader sees at the top of the page, not its social-share image.
  const shot = await pageHeroScreenshot(pageUrl).catch(() => null);
  if (!shot) return null;
  const [asset] = await db
    .insert(schema.assets)
    .values({
      siteId,
      mime: shot.mime,
      dataBase64: shot.data.toString("base64"),
      alt: `Cover image: ${title}`.slice(0, 200),
      description: `Hero picture of ${pageUrl}, taken from the page. Use it as the hero image of an article on this page.`,
      library: true,
      sourceUrl,
    })
    .returning({ id: schema.assets.id });
  return { assetId: asset.id, sourceUrl, alt: title };
}

/** Saves one call-to-action banner to the library, in the site's colors. */
export async function saveCtaImage(siteId: string, siteName: string, siteUrl: string, headline: string, button: string, style: CtaStyle) {
  const db = await getDb();
  const png = await renderCtaImage({ headline, button, brand: siteName, style, look: await brandFor(siteUrl) });
  await db.insert(schema.assets).values({
    siteId,
    mime: "image/png",
    dataBase64: png.toString("base64"),
    alt: `Call to action: ${headline}`.slice(0, 200),
    description: `Call-to-action banner: "${headline}", button "${button}". Use it at the end of an article.`,
    library: true,
    sourceUrl: CTA_SOURCE,
  });
}

const CTA_STYLE_ORDER: CtaStyle[] = ["indigo", "dark", "light"];

/**
 * Re-renders the site's library covers and CTA banners with the site's current logo and colors.
 * Updates each image in place, so articles that use it keep working. Returns how many images were redrawn.
 */
export async function regenerateSiteCovers(siteId: string, siteName: string, siteUrl: string, apply: boolean): Promise<{ covers: number; ctas: number }> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.assets)
    .where(and(eq(schema.assets.siteId, siteId), eq(schema.assets.library, true)))
    .orderBy(schema.assets.createdAt);
  const covers = rows.filter((r) => r.sourceUrl === COVER_SOURCE);
  const ctas = rows.filter((r) => r.sourceUrl === CTA_SOURCE);
  if (!apply) return { covers: covers.length, ctas: ctas.length };

  const look = await brandFor(siteUrl);
  const host = hostOf(siteUrl);
  for (const row of covers) {
    const title = row.alt.replace(/^Blog cover: /, "");
    const png = await renderBlogCover({ title, brand: siteName, host, look });
    await db.update(schema.assets).set({ dataBase64: png.toString("base64") }).where(eq(schema.assets.id, row.id));
  }
  // CTA rows were saved in one batch per headline, in INDIGO, DARK, LIGHT order.
  const ctaByHeadline = new Map<string, typeof ctas>();
  for (const row of ctas) ctaByHeadline.set(row.alt, [...(ctaByHeadline.get(row.alt) ?? []), row]);
  for (const [alt, group] of ctaByHeadline) {
    const headline = alt.replace(/^Call to action: /, "");
    const button = group[0].description.match(/button "([^"]*)"/)?.[1] ?? "Start free";
    for (const [i, row] of group.entries()) {
      const png = await renderCtaImage({ headline, button, brand: siteName, style: CTA_STYLE_ORDER[i] ?? "indigo", look });
      await db.update(schema.assets).set({ dataBase64: png.toString("base64") }).where(eq(schema.assets.id, row.id));
    }
  }
  return { covers: covers.length, ctas: ctas.length };
}
