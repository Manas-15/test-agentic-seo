import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { markdownToHtml, resolveAssets } from "@/lib/publishers/render";
import { demoImageFor } from "@/lib/demo-images";
import { needsCoverImage } from "@/lib/agents/content-context";
import { BlogPreview } from "@/components/blog-preview";

export const metadata: Metadata = {
  title: "Article preview",
  robots: { index: false, follow: false },
};

/** Blog-style preview of one draft, opened in a new tab from the ticket page. Only the site's owner can see it. */
export default async function ArticlePreview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) notFound();

  const db = await getDb();
  const [row] = await db
    .select({ article: schema.articles, siteName: schema.sites.name, siteUrl: schema.sites.siteUrl, ticketType: schema.tickets.type, ticketUrl: schema.tickets.targetUrl })
    .from(schema.articles)
    .innerJoin(schema.sites, eq(schema.sites.id, schema.articles.siteId))
    .innerJoin(schema.tickets, eq(schema.tickets.id, schema.articles.ticketId))
    .where(and(eq(schema.articles.id, id), eq(schema.sites.ownerId, user.id)))
    .limit(1);
  if (!row) notFound();

  const a = row.article;
  const html = markdownToHtml(resolveAssets(a.bodyMarkdown, (assetId) => `/api/assets/${assetId}`));
  const own = a.images[0];
  // Link and snippet edits have no cover, so the preview shows no stock photo either.
  const hero = own ? { src: `/api/assets/${own.assetId}`, alt: own.alt, caption: own.caption } : row.ticketType !== "refresh" && needsCoverImage(row.ticketType, row.ticketUrl) ? demoImageFor(a.slug) : undefined;

  return (
    <BlogPreview
      title={a.title}
      excerpt={a.excerpt || a.metaDescription}
      html={html}
      faq={a.faq}
      siteName={row.siteName}
      siteHost={row.siteUrl.replace(/^https?:\/\//, "").replace(/\/$/, "")}
      createdAt={a.createdAt}
      hero={hero}
    />
  );
}
