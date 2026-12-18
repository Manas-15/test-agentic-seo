import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { AppShell } from "@/components/app-shell";
import { adminNav } from "@/components/app-nav";
import { UserFooter } from "@/components/user-footer";
import { PageHeader } from "../../admin-ui";
import { PostForm } from "../post-form";

export const metadata: Metadata = { title: "Admin: new blog post" };

export default async function NewPostPage() {
  const user = await requireAdmin();
  return (
    <AppShell groups={adminNav()} title="Admin: new blog post" footer={<UserFooter name={user.name} email={user.email} admin />}>
      <div className="mx-auto w-full max-w-4xl">
        <PageHeader title="New post" description="Save it as a draft and check the scores, or publish it straight away." />
        <PostForm
          isNew
          initial={{ slug: "", title: "", description: "", pillar: "tools", type: "guide", keyword: "", tags: [], faq: [], author: "AgenticSEO Editorial Team", bodyMarkdown: "" }}
        />
      </div>
    </AppShell>
  );
}
