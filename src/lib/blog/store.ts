import "server-only";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { BlogPostRow } from "@/db/schema";
import { getPost, getPostBody, getPosts, parseFrontmatter, renderMarkdown, type BlogMeta, type Doc, type Faq } from "@/lib/content";
import { scorePost, type PostScores } from "./score";

// Blog posts come from two places: the markdown files in content/blog (published by hand in git) and the
// blog_posts table (written or uploaded in the admin panel). Only published table rows reach the public site.

export type PostInput = {
  slug: string;
  title: string;
  description: string;
  pillar: string;
  type: string;
  keyword: string;
  tags: string[];
  faq: Faq[];
  author: string;
  bodyMarkdown: string;
};

/** A post for the admin panel, from either source, with its scores. */
export type ManagedPost = PostInput & {
  source: "file" | "db";
  id?: string;
  status: "published" | "draft" | "in_repo";
  date: string;
  updatedAt: string;
  scores: PostScores;
};

const TYPES = ["listicle", "guide", "comparison", "news"] as const;
const isoDate = (d: Date) => d.toISOString().slice(0, 10);
const countWords = (s: string) => s.split(/\s+/).filter(Boolean).length;

export function rowToDoc(row: BlogPostRow): Doc<BlogMeta> {
  const { html, toc } = renderMarkdown(row.bodyMarkdown);
  const words = countWords(row.bodyMarkdown);
  return {
    slug: row.slug,
    html,
    toc,
    words,
    minutes: Math.max(1, Math.round(words / 230)),
    meta: {
      title: row.title,
      description: row.description,
      date: isoDate(row.publishedAt ?? row.createdAt),
      updated: isoDate(row.updatedAt),
      author: row.author || "AgenticSEO Editorial Team",
      pillar: row.pillar,
      type: (TYPES as readonly string[]).includes(row.type) ? (row.type as BlogMeta["type"]) : "guide",
      keyword: row.keyword || undefined,
      tags: row.tags ?? [],
      faq: row.faq ?? [],
    },
  };
}

/** Every public post, newest first. A database row with the same slug as a markdown file replaces that file (and can unpublish it). */
export async function loadPosts(): Promise<Doc<BlogMeta>[]> {
  const db = await getDb();
  const rows = await db.select().from(schema.blogPosts);
  const overridden = new Set(rows.map((r) => r.slug));
  const files = getPosts().filter((p) => !overridden.has(p.slug));
  const live = rows.filter((r) => r.status === "published").map(rowToDoc);
  return [...files, ...live].sort((a, b) => (b.meta.date ?? "").localeCompare(a.meta.date ?? ""));
}

/** One public post by slug. */
/** The markdown body of a published post (table row or content file), for the agent-facing markdown version. */
export async function loadPostMarkdown(slug: string): Promise<string | undefined> {
  const db = await getDb();
  const [row] = await db.select().from(schema.blogPosts).where(eq(schema.blogPosts.slug, slug)).limit(1);
  if (row) return row.status === "published" ? row.bodyMarkdown : undefined;
  return getPostBody(slug);
}

export async function loadPost(slug: string): Promise<Doc<BlogMeta> | undefined> {
  const db = await getDb();
  const [row] = await db.select().from(schema.blogPosts).where(eq(schema.blogPosts.slug, slug)).limit(1);
  if (row) return row.status === "published" ? rowToDoc(row) : undefined;
  return getPost(slug);
}

const scoreOf = (p: PostInput) => scorePost({ title: p.title, description: p.description, keyword: p.keyword, faq: p.faq, bodyMarkdown: p.bodyMarkdown });

export function rowToManaged(row: BlogPostRow): ManagedPost {
  const p: PostInput = {
    slug: row.slug,
    title: row.title,
    description: row.description,
    pillar: row.pillar,
    type: row.type,
    keyword: row.keyword,
    tags: row.tags ?? [],
    faq: row.faq ?? [],
    author: row.author,
    bodyMarkdown: row.bodyMarkdown,
  };
  return {
    ...p,
    source: "db",
    id: row.id,
    status: row.status === "published" ? "published" : "draft",
    date: isoDate(row.publishedAt ?? row.createdAt),
    updatedAt: isoDate(row.updatedAt),
    scores: scoreOf(p),
  };
}

/** A markdown file post for the admin panel (read-only there: edit it in content/blog). */
export function fileToManaged(slug: string): ManagedPost | undefined {
  const doc = getPost(slug);
  const body = getPostBody(slug);
  if (!doc || body === undefined) return undefined;
  const p: PostInput = {
    slug,
    title: doc.meta.title,
    description: doc.meta.description,
    pillar: doc.meta.pillar,
    type: doc.meta.type,
    keyword: doc.meta.keyword ?? "",
    tags: doc.meta.tags,
    faq: doc.meta.faq,
    author: doc.meta.author,
    bodyMarkdown: body,
  };
  return { ...p, source: "file", status: "in_repo", date: doc.meta.date, updatedAt: doc.meta.updated ?? doc.meta.date, scores: scoreOf(p) };
}

/** One database post for the admin panel, by id. */
export async function getManagedById(id: string): Promise<ManagedPost | undefined> {
  const db = await getDb();
  const [row] = await db.select().from(schema.blogPosts).where(eq(schema.blogPosts.id, id)).limit(1);
  return row ? rowToManaged(row) : undefined;
}

/** All posts for the admin list: database posts (latest update first), then the markdown files. */
export async function listManagedPosts(): Promise<ManagedPost[]> {
  const db = await getDb();
  const rows = await db.select().from(schema.blogPosts).orderBy(desc(schema.blogPosts.updatedAt));
  const dbPosts = rows.map(rowToManaged);
  const taken = new Set(dbPosts.map((p) => p.slug));
  const filePosts = getPosts()
    .filter((p) => !taken.has(p.slug))
    .map((p) => fileToManaged(p.slug))
    .filter((p): p is ManagedPost => Boolean(p));
  return [...dbPosts, ...filePosts];
}

/** Markdown with frontmatter, the same format as the files in content/blog. */
export function toMarkdown(p: PostInput & { date?: string }): string {
  const lines = [
    "---",
    `title: ${JSON.stringify(p.title)}`,
    `description: ${JSON.stringify(p.description)}`,
    `date: ${p.date ?? isoDate(new Date())}`,
    `author: ${JSON.stringify(p.author)}`,
    `pillar: ${p.pillar}`,
    `type: ${p.type}`,
    ...(p.keyword ? [`keyword: ${JSON.stringify(p.keyword)}`] : []),
    `tags: ${JSON.stringify(p.tags)}`,
    `faq: ${JSON.stringify(p.faq)}`,
    "---",
    "",
  ];
  return lines.join("\n") + p.bodyMarkdown.trim() + "\n";
}

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 90);

/** Reads an uploaded .md file: frontmatter fields plus the body. Missing fields get defaults. */
export function parseUpload(raw: string, fileName: string): PostInput {
  const { data, body } = parseFrontmatter(raw);
  const str = (k: string) => (typeof data[k] === "string" || typeof data[k] === "number" ? String(data[k]).trim() : "");
  const tags = Array.isArray(data.tags) ? data.tags.map(String) : str("tags").split(",").map((t) => t.trim()).filter(Boolean);
  const faq: Faq[] = Array.isArray(data.faq)
    ? data.faq.flatMap((f) => (f && typeof f === "object" && "q" in f && "a" in f ? [{ q: String(f.q), a: String(f.a) }] : []))
    : [];
  return {
    slug: slugify(str("slug") || fileName.replace(/\.md$/i, "")),
    title: str("title"),
    description: str("description"),
    pillar: str("pillar") || "tools",
    type: str("type") || "guide",
    keyword: str("keyword"),
    tags,
    faq,
    author: str("author") || "AgenticSEO Editorial Team",
    bodyMarkdown: body.trim(),
  };
}

/** Returns a problem with the post, or null when it can be saved. */
export function validatePost(p: PostInput): string | null {
  if (!p.title.trim()) return "Add a title.";
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug)) return "The address (slug) may use lowercase letters, numbers and dashes only.";
  if (p.bodyMarkdown.trim().length < 200) return "The article body needs at least 200 characters.";
  return null;
}
