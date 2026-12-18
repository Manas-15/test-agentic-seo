import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { fileToManaged } from "@/lib/blog/store";
import { AppShell } from "@/components/app-shell";
import { adminNav } from "@/components/app-nav";
import { UserFooter } from "@/components/user-footer";
import { PageHeader } from "../../../admin-ui";
import { ScorePanel, StatusBadge } from "../../blog-ui";
import { editRepoPostAction } from "../../actions";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Admin: blog post scores" };

export default async function FilePostPage({ params }: { params: Promise<{ slug: string }> }) {
  const user = await requireAdmin();
  const post = fileToManaged((await params).slug);
  if (!post) notFound();

  return (
    <AppShell groups={adminNav()} title="Admin: blog post scores" footer={<UserFooter name={user.name} email={user.email} admin />}>
      <div className="mx-auto w-full max-w-9xl">
        <PageHeader title={post.title} description={`/blog/${post.slug}`} />
        <div className="mb-6 flex flex-wrap items-center gap-3 text-sm">
          <StatusBadge status={post.status} />
          <Link href={`/blog/${post.slug}`} target="_blank" className="underline">
            View live post
          </Link>
          <a href={`/admin/blog/export?slug=${post.slug}`} className="underline">
            Export .md
          </a>
        </div>
        <form action={editRepoPostAction.bind(null, post.slug)} className="mb-6 max-w-2xl space-y-2">
          <p className="text-sm text-muted-foreground">
            This post comes from a markdown file in content/blog. Make it editable here to change its text, publish or unpublish it. The live page does not change until you do.
          </p>
          <Button type="submit" variant="outline" size="sm">
            Make editable here
          </Button>
        </form>
        <div className="max-w-md">
          <ScorePanel scores={post.scores} />
        </div>
      </div>
    </AppShell>
  );
}
