import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { listManagedPosts } from "@/lib/blog/store";
import { AppShell } from "@/components/app-shell";
import { adminNav } from "@/components/app-nav";
import { UserFooter } from "@/components/user-footer";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader, day } from "../admin-ui";
import { deletePostAction, editRepoPostAction, importPostAction, setPostStatusAction } from "./actions";
import { BlogRowActions } from "./row-actions";
import { ImportForm } from "./import-form";
import { Flash, GROUPS, ScoreChips, StatusBadge } from "./blog-ui";
import { Pager, SearchBox } from "../list-controls";

const BLOG_PAGE_SIZE = 20;

export const metadata: Metadata = { title: "Admin: blog" };

type Search = Promise<Record<string, string | undefined>>;

export default async function AdminBlogPage({ searchParams }: { searchParams: Search }) {
  const user = await requireAdmin();
  const params = await searchParams;
  const posts = await listManagedPosts();
  const q = (params.q ?? "").trim();
  const term = q.toLowerCase();
  const matches = term ? posts.filter((p) => [p.title, p.slug, p.keyword ?? ""].some((v) => v.toLowerCase().includes(term))) : posts;
  const pageCount = Math.max(1, Math.ceil(matches.length / BLOG_PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.floor(Number(params.page)) || 1), pageCount);
  const shown = matches.slice((page - 1) * BLOG_PAGE_SIZE, page * BLOG_PAGE_SIZE);
  const avg = (k: (typeof GROUPS)[number]["key"]) => (posts.length ? Math.round(posts.reduce((s, p) => s + p.scores[k], 0) / posts.length) : 0);

  return (
    <AppShell groups={adminNav()} title="Admin: blog" footer={<UserFooter name={user.name} email={user.email} admin />}>
      <div className="mx-auto w-full max-w-9xl space-y-6">
        <PageHeader
          title="Blog"
          description="Write, upload and publish articles. Drafts are visible only to admins. Posts from content/blog are read-only here."
          search={<SearchBox base="/admin/blog" q={q} placeholder="Search by title, slug or keyword" />}
          action={{ href: "/admin/blog/new", label: "New post" }}
        />
        <Flash params={params} />

        <div className="grid gap-4 sm:grid-cols-4">
          <Card size="sm">
            <CardHeader>
              <CardDescription>Posts</CardDescription>
              <CardTitle className="text-2xl tabular-nums">{posts.length}</CardTitle>
            </CardHeader>
          </Card>
          {GROUPS.map((g) => (
            <Card key={g.key} size="sm">
              <CardHeader>
                <CardDescription title={g.hint}>Average {g.label}</CardDescription>
                <CardTitle className="text-2xl tabular-nums">{avg(g.key)}</CardTitle>
              </CardHeader>
            </Card>
          ))}
        </div>

        <Card size="sm">
          <CardHeader>
            <CardTitle className="text-sm">Upload a .md file</CardTitle>
            <CardDescription>
              Frontmatter fields as in content/blog (title, description, pillar, type, keyword, tags, faq, author, slug). The same slug as a database post updates it. The slug of a markdown post in content/blog replaces that post on the live site. A new slug creates a draft.
            </CardDescription>
          </CardHeader>
          <ImportForm action={importPostAction} />
        </Card>

        <div className="overflow-hidden rounded-lg border bg-white px-2 pb-1">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Post</TableHead>
                <TableHead>Scores</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Updated</TableHead>
                <TableHead className="w-[1%] whitespace-nowrap text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    {q ? `No posts match "${q}".` : "No posts yet. Create one or upload a .md file."}
                  </TableCell>
                </TableRow>
              ) : null}
              {shown.map((p) => {
                const key = p.id ?? `file-${p.slug}`;
                const exportHref = p.id ? `/admin/blog/export?id=${p.id}` : `/admin/blog/export?slug=${p.slug}`;
                return (
                  <TableRow key={key}>
                    <TableCell className="max-w-sm whitespace-normal">
                      <p className="font-medium">{p.title}</p>
                      <p className="text-xs text-muted-foreground">/blog/{p.slug}</p>
                    </TableCell>
                    <TableCell>
                      <ScoreChips scores={p.scores} />
                    </TableCell>
                    <TableCell className="text-sm">{p.pillar}</TableCell>
                    <TableCell>
                      <StatusBadge status={p.status} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm">{day(p.updatedAt)}</TableCell>
                    <TableCell>
                      <BlogRowActions
                        title={p.title}
                        slug={p.slug}
                        status={p.status}
                        hasId={Boolean(p.id)}
                        editHref={p.id ? `/admin/blog/${p.id}` : null}
                        exportHref={exportHref}
                        editRepo={p.id ? null : editRepoPostAction.bind(null, p.slug)}
                        setStatus={p.id ? setPostStatusAction.bind(null, p.id) : null}
                        remove={p.id ? deletePostAction.bind(null, p.id) : null}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <Pager base="/admin/blog" state={{ q }} page={page} pageCount={pageCount} pageSize={BLOG_PAGE_SIZE} />
        </div>
        <p className="text-xs text-muted-foreground">
          Scores are code checks, not AI: SEO covers search basics, AEO covers direct answers and FAQ, GEO covers sources and quotable lists. Green is 85 or more, amber 60 to 84, red below 60.
        </p>
      </div>
    </AppShell>
  );
}
