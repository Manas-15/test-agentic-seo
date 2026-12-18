import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { markdownToHtml, publicAssetUrl, resolveAssets } from "@/lib/publishers/render";
import { renderArticleMarkdown } from "@/lib/markdown-format";
import { withDefaults } from "@/lib/site-config";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  const db = await getDb();
  const [row] = await db
    .select({ article: schema.articles, site: schema.sites })
    .from(schema.articles)
    .innerJoin(schema.sites, eq(schema.sites.id, schema.articles.siteId))
    .where(and(eq(schema.articles.id, id), eq(schema.sites.ownerId, user.id)))
    .limit(1);
  if (!row) return new Response("Not found", { status: 404 });
  const a = row.article;
  const config = withDefaults(row.site.config);
  const md = resolveAssets(a.bodyMarkdown, publicAssetUrl);
  const format = new URL(req.url).searchParams.get("format") === "html" ? "html" : "md";

  const body =
    format === "html"
      ? `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>${escape(a.metaTitle || a.title)}</title>
<meta name="description" content="${escape(a.metaDescription)}">
${a.schemaJsonLd ? `<script type="application/ld+json">${JSON.stringify(a.schemaJsonLd).replace(/</g, "\\u003c")}</script>` : ""}
</head><body><article><h1>${escape(a.title)}</h1>
${markdownToHtml(md)}
</article></body></html>`
      : renderArticleMarkdown({ ...a, bodyMarkdown: md }, config.markdownFormat.id, { name: row.site.name, audience: config.business.audience });

  return new Response(body, {
    headers: {
      "content-type": format === "html" ? "text/html; charset=utf-8" : "text/markdown; charset=utf-8",
      "content-disposition": `attachment; filename="${a.slug}.${format}"`,
    },
  });
}

function escape(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
}
