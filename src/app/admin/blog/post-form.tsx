"use client";

import { useActionState } from "react";
import { savePostAction, type SaveState } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import type { PostInput } from "@/lib/blog/store";

const PILLARS = [
  { value: "ai-visibility", label: "AI Visibility" },
  { value: "tools", label: "Tools & Reviews" },
  { value: "saas-seo", label: "SaaS Growth" },
  { value: "analytics", label: "Measurement" },
  { value: "content-automation", label: "Content Ops" },
];
const TYPES = ["guide", "listicle", "comparison", "news"];

const field = "space-y-1.5";

/** The create and edit form. Saving keeps the current status; "Save and publish" makes the post live. */
export function PostForm({ id, initial, isNew, status }: { id?: string; initial: PostInput; isNew?: boolean; status?: "published" | "draft" }) {
  const [state, action, pending] = useActionState<SaveState, FormData>(savePostAction, null);
  const faqJson = JSON.stringify(initial.faq, null, 2);
  return (
    <form action={action} className="space-y-5">
      {id ? <input type="hidden" name="id" value={id} /> : null}
      {state?.error ? <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700 ring-1 ring-rose-200">{state.error}</p> : null}

      <div className={field}>
        <Label htmlFor="title">Title</Label>
        <Input id="title" name="title" required defaultValue={initial.title} placeholder="For example: The best AI visibility tools in 2026" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className={field}>
          <Label htmlFor="slug">Address (slug)</Label>
          <Input id="slug" name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={initial.slug} placeholder="best-ai-visibility-tools" />
          <p className="text-xs text-muted-foreground">Lowercase letters, numbers and dashes. The post lives at /blog/&lt;slug&gt;.</p>
        </div>
        <div className={field}>
          <Label htmlFor="keyword">Main keyword</Label>
          <Input id="keyword" name="keyword" defaultValue={initial.keyword} placeholder="AI visibility tools" />
        </div>
      </div>
      <div className={field}>
        <Label htmlFor="description">Description (meta, 120 to 160 characters)</Label>
        <Textarea id="description" name="description" rows={2} defaultValue={initial.description} />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className={field}>
          <Label htmlFor="pillar">Category</Label>
          <select id="pillar" name="pillar" defaultValue={initial.pillar} className="h-9 rounded-md border bg-background px-2 text-sm">
            {PILLARS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <div className={field}>
          <Label htmlFor="type">Type</Label>
          <select id="type" name="type" defaultValue={initial.type} className="h-9 rounded-md border bg-background px-2 text-sm">
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div className={field}>
          <Label htmlFor="author">Author</Label>
          <Input id="author" name="author" defaultValue={initial.author} />
        </div>
      </div>
      <div className={field}>
        <Label htmlFor="tags">Tags (comma separated)</Label>
        <Input id="tags" name="tags" defaultValue={initial.tags.join(", ")} />
      </div>
      <div className={field}>
        <Label htmlFor="body">Article (markdown)</Label>
        <Textarea id="body" name="body" rows={22} className="font-mono text-sm" defaultValue={initial.bodyMarkdown} placeholder={"## Your first section\n\nThe direct answer comes first.\n\n## FAQ\n\n..."} />
      </div>
      <div className={field}>
        <Label htmlFor="faq">FAQ (JSON list of questions and answers)</Label>
        <Textarea id="faq" name="faq" rows={6} className="font-mono text-xs" defaultValue={faqJson === "[]" ? "" : faqJson} placeholder={'[{"q": "Question?", "a": "Answer."}]'} />
      </div>

      <Card size="sm">
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">{status === "published" ? "This post is live. Save changes, or unpublish it from the list." : "Drafts are visible only to admins until published."}</p>
          <div className="flex gap-2">
            {isNew || status !== "published" ? (
              <Button type="submit" name="intent" value="save" variant="outline" disabled={pending}>
                {isNew ? "Save as draft" : "Save draft"}
              </Button>
            ) : (
              <Button type="submit" name="intent" value="save" variant="outline" disabled={pending}>
                Save changes
              </Button>
            )}
            {status !== "published" ? (
              <Button type="submit" name="intent" value="publish" disabled={pending}>
                {isNew ? "Save and publish" : "Publish"}
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
