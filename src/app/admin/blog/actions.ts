"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { getPosts } from "@/lib/content";
import { fileToManaged, parseUpload, validatePost, type PostInput } from "@/lib/blog/store";
import type { Faq } from "@/lib/content";

// Admin actions for blog posts stored in the blog_posts table. Markdown files in content/blog are read-only here.

const PILLARS = ["ai-visibility", "tools", "saas-seo", "analytics", "content-automation"];
const TYPES = ["listicle", "guide", "comparison", "news"];
const MAX_UPLOAD = 1_000_000;

function refreshBlog(...ids: string[]) {
  revalidatePath("/blog", "layout");
  revalidatePath("/");
  revalidatePath("/sitemap.xml");
  revalidatePath("/admin/blog");
  for (const id of ids) revalidatePath(`/admin/blog/${id}`);
}

/** Free-text to the form's fields. Bad JSON in the FAQ box is reported back, not silently dropped. */
function readForm(fd: FormData): { post: PostInput; intent: string; error?: string } {
  const text = (k: string) => String(fd.get(k) ?? "").trim();
  let faq: Faq[] = [];
  const faqRaw = text("faq");
  let error: string | undefined;
  if (faqRaw) {
    try {
      const parsed: unknown = JSON.parse(faqRaw);
      if (!Array.isArray(parsed)) throw new Error("not a list");
      faq = parsed.flatMap((f) => (f && typeof f === "object" && "q" in f && "a" in f ? [{ q: String(f.q), a: String(f.a) }] : []));
    } catch {
      error = 'The FAQ must be a JSON list like [{"q": "Question?", "a": "Answer."}].';
    }
  }
  const pillar = text("pillar");
  const type = text("type");
  return {
    intent: text("intent"),
    error,
    post: {
      slug: text("slug").toLowerCase(),
      title: text("title"),
      description: text("description"),
      pillar: PILLARS.includes(pillar) ? pillar : "tools",
      type: TYPES.includes(type) ? type : "guide",
      keyword: text("keyword"),
      tags: text("tags").split(",").map((t) => t.trim()).filter(Boolean),
      faq,
      author: text("author") || "AgenticSEO Editorial Team",
      bodyMarkdown: String(fd.get("body") ?? "").trim(),
    },
  };
}

/** A slug is free when no other database post uses it and, for a new post, no markdown file uses it. */
async function slugProblem(slug: string, ownId?: string): Promise<string | null> {
  const db = await getDb();
  const [other] = await db.select({ id: schema.blogPosts.id }).from(schema.blogPosts).where(eq(schema.blogPosts.slug, slug)).limit(1);
  if (other) return other.id === ownId ? null : `"${slug}" is already used by another post. Pick another address.`;
  if (getPosts().some((p) => p.slug === slug)) return `"${slug}" is already a markdown post in content/blog. Pick another address.`;
  return null;
}

/** Makes a markdown post editable: copies it into the database as published (the live page does not change). */
export async function editRepoPostAction(slug: string) {
  await requireAdmin();
  const db = await getDb();
  const [existing] = await db.select().from(schema.blogPosts).where(eq(schema.blogPosts.slug, slug)).limit(1);
  if (existing) redirect(`/admin/blog/${existing.id}`);
  const file = fileToManaged(slug);
  if (!file) redirect("/admin/blog?error=That+post+is+not+in+content%2Fblog.");
  const published = new Date(`${file.date}T00:00:00Z`);
  const [created] = await db
    .insert(schema.blogPosts)
    .values({
      slug: file.slug,
      title: file.title,
      description: file.description,
      pillar: file.pillar,
      type: file.type,
      keyword: file.keyword,
      tags: file.tags,
      faq: file.faq,
      author: file.author,
      bodyMarkdown: file.bodyMarkdown,
      status: "published",
      publishedAt: Number.isNaN(published.getTime()) ? new Date() : published,
      updatedAt: new Date(),
    })
    .returning({ id: schema.blogPosts.id });
  refreshBlog(created.id);
  redirect(`/admin/blog/${created.id}?copied=1`);
}

export type SaveState = { error?: string } | null;

/** Create or update a post. intent "publish" makes it live; "save" keeps its current status. */
export async function savePostAction(_prev: SaveState, fd: FormData): Promise<SaveState> {
  await requireAdmin();
  const { post, intent, error } = readForm(fd);
  if (error) return { error };
  const problem = validatePost(post) ?? (await slugProblem(post.slug, String(fd.get("id") ?? "") || undefined));
  if (problem) return { error: problem };

  const db = await getDb();
  const id = String(fd.get("id") ?? "");
  const now = new Date();
  const values = {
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
    updatedAt: now,
  };

  if (id) {
    const [existing] = await db.select().from(schema.blogPosts).where(eq(schema.blogPosts.id, id)).limit(1);
    if (!existing) return { error: "This post no longer exists." };
    const status = intent === "publish" ? "published" : existing.status;
    await db
      .update(schema.blogPosts)
      .set({ ...values, status, publishedAt: status === "published" ? (existing.publishedAt ?? now) : existing.publishedAt })
      .where(eq(schema.blogPosts.id, id));
    refreshBlog(id);
    redirect(`/admin/blog/${id}?saved=1`);
  }

  const status = intent === "publish" ? "published" : "draft";
  const [created] = await db
    .insert(schema.blogPosts)
    .values({ ...values, status, publishedAt: status === "published" ? now : null })
    .returning({ id: schema.blogPosts.id });
  refreshBlog(created.id);
  redirect(`/admin/blog/${created.id}?saved=1`);
}

/** Publish or unpublish a post. Publishing keeps the first publish date. */
export async function setPostStatusAction(id: string, status: "published" | "draft") {
  await requireAdmin();
  const db = await getDb();
  const [row] = await db.select().from(schema.blogPosts).where(eq(schema.blogPosts.id, id)).limit(1);
  if (!row) return;
  const now = new Date();
  await db
    .update(schema.blogPosts)
    .set({ status, publishedAt: status === "published" ? (row.publishedAt ?? now) : row.publishedAt, updatedAt: now })
    .where(eq(schema.blogPosts.id, id));
  refreshBlog(id);
}

/** Permanently deletes a database post. File posts cannot be deleted here. */
export async function deletePostAction(id: string) {
  await requireAdmin();
  const db = await getDb();
  await db.delete(schema.blogPosts).where(eq(schema.blogPosts.id, id));
  refreshBlog();
  redirect("/admin/blog?deleted=1");
}

/** Uploads a .md file. Same slug as a database post updates that post; a new slug creates a draft. */
export async function importPostAction(fd: FormData) {
  await requireAdmin();
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) redirect("/admin/blog?error=Choose+a+.md+file+first.");
  if (file.size > MAX_UPLOAD) redirect("/admin/blog?error=The+file+is+larger+than+1+MB.");
  const post = parseUpload(await file.text(), file.name);
  const problem = validatePost(post);
  if (problem) redirect(`/admin/blog?error=${encodeURIComponent(problem)}`);

  const db = await getDb();
  const now = new Date();
  const values = { ...post, updatedAt: now };
  const [existing] = await db.select().from(schema.blogPosts).where(eq(schema.blogPosts.slug, post.slug)).limit(1);
  let id: string;
  let flag = "imported";
  if (existing) {
    // Same slug as a database post: update it, keeping its status.
    await db.update(schema.blogPosts).set(values).where(eq(schema.blogPosts.id, existing.id));
    id = existing.id;
    flag = "updated";
  } else {
    // Same slug as a markdown post in content/blog: the upload replaces it on the live site, so it is published
    // with the repo post's date. Any other new slug is created as a draft.
    const repo = fileToManaged(post.slug);
    const published = repo ? new Date(`${repo.date}T00:00:00Z`) : null;
    const [created] = await db
      .insert(schema.blogPosts)
      .values(
        repo
          ? { ...values, status: "published", publishedAt: published && !Number.isNaN(published.getTime()) ? published : now }
          : { ...values, status: "draft" },
      )
      .returning({ id: schema.blogPosts.id });
    id = created.id;
    if (repo) flag = "replaced";
  }
  refreshBlog(id);
  redirect(`/admin/blog/${id}?${flag}=1`);
}
