import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { fileToManaged, getManagedById, toMarkdown } from "@/lib/blog/store";

// Downloads a post as a .md file in the same format as content/blog, so it can be uploaded again or kept in git.
export async function GET(req: Request) {
  await requireAdmin();
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  const post = id ? await getManagedById(id) : fileToManaged(url.searchParams.get("slug") ?? "");
  if (!post) notFound();
  const md = toMarkdown({
    slug: post.slug,
    title: post.title,
    description: post.description,
    pillar: post.pillar,
    type: post.type,
    keyword: post.keyword,
    tags: post.tags,
    faq: post.faq,
    author: post.author,
    bodyMarkdown: post.bodyMarkdown,
    date: post.date,
  });
  return new Response(md, {
    headers: { "Content-Type": "text/markdown; charset=utf-8", "Content-Disposition": `attachment; filename="${post.slug}.md"` },
  });
}
