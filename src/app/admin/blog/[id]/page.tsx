import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { MARKETING_URL } from "@/lib/company";
import { getManagedById } from "@/lib/blog/store";
import { AppShell } from "@/components/app-shell";
import { adminNav } from "@/components/app-nav";
import { UserFooter } from "@/components/user-footer";
import { Button } from "@/components/ui/button";
import { PageHeader } from "../../admin-ui";
import { PostForm } from "../post-form";
import { Flash, ScorePanel, StatusBadge } from "../blog-ui";
import { setPostStatusAction } from "../actions";

export const metadata: Metadata = { title: "Admin: edit blog post" };

export default async function EditPostPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireAdmin();
  const post = await getManagedById((await params).id);
  if (!post || !post.id) notFound();
  const flash = await searchParams;

  return (
    <AppShell groups={adminNav()} title="Admin: edit blog post" footer={<UserFooter name={user.name} email={user.email} admin />}>
      <div className="mx-auto w-full max-w-9xl">
        <PageHeader title="Edit post" description={`/blog/${post.slug}`} />
        <Flash params={flash} />
        <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
          <StatusBadge status={post.status} />
          {post.status === "published" ? (
            <Link href={`${MARKETING_URL}/blog/${post.slug}`} target="_blank" className="underline">
              View live post
            </Link>
          ) : null}
          <a href={`/admin/blog/export?id=${post.id}`} className="underline">
            Export .md
          </a>
          {post.status === "published" ? (
            <form action={setPostStatusAction.bind(null, post.id, "draft")}>
              <Button type="submit" variant="outline" size="sm">
                Unpublish
              </Button>
            </form>
          ) : null}
        </div>
        <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
          <PostForm id={post.id} initial={post} status={post.status === "published" ? "published" : "draft"} />
          <aside className="lg:sticky lg:top-6 lg:self-start">
            <ScorePanel scores={post.scores} />
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
