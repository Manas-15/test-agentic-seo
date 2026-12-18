import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireSite } from "@/lib/auth";
import { addLearningAction, deleteLearningAction, toggleLearningAction } from "@/app/actions";
import { ActionButton, ActionForm } from "@/components/forms";
import { Field, Select, Textarea, timeAgo } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const SCOPE: Record<string, string> = { business: "Everyone", writing: "Writer", qa: "QA", research: "Research + audit" };

export default async function Lessons({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const lessons = await db.select().from(schema.learnings).where(eq(schema.learnings.siteId, site.id)).orderBy(desc(schema.learnings.createdAt));
  const active = lessons.filter((l) => l.active).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Lessons</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Read the output, then teach the agents about your business and your customers. Active lessons go into every prompt.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card size="sm">
          <CardContent>
            <div className="text-xs text-muted-foreground">Active</div>
            <div className="text-2xl font-semibold tabular-nums">{active}</div>
          </CardContent>
        </Card>
        <Card size="sm">
          <CardContent>
            <div className="text-xs text-muted-foreground">Paused</div>
            <div className="text-2xl font-semibold tabular-nums">{lessons.length - active}</div>
          </CardContent>
        </Card>
        <Card size="sm">
          <CardContent>
            <div className="text-xs text-muted-foreground">Last added</div>
            <div className="text-sm font-medium">{lessons[0] ? timeAgo(lessons[0].createdAt) : "never"}</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-3">
          {lessons.length === 0 && (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No lessons yet. Read a few drafts, then add what the agents got wrong.
              </CardContent>
            </Card>
          )}
          {lessons.map((l) => (
            <Card key={l.id} size="sm" className={cn(!l.active && "opacity-60 ring-dashed")}>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="flex flex-wrap items-center gap-2">
                    <Badge className="bg-brand-50 text-brand-700">{SCOPE[l.scope]}</Badge>
                    {!l.active && <Badge variant="outline">Paused</Badge>}
                    <span>{timeAgo(l.createdAt)}</span>
                    {l.ticketId && (
                      <Link className="text-brand-700 underline" href={`/sites/${site.id}/tickets/${l.ticketId}`}>
                        from ticket
                      </Link>
                    )}
                  </span>
                  <span className="flex gap-1">
                    <ActionButton variant="ghost" run={toggleLearningAction.bind(null, site.id, l.id, !l.active)}>
                      {l.active ? "Pause" : "Activate"}
                    </ActionButton>
                    <ActionButton variant="ghost" run={deleteLearningAction.bind(null, site.id, l.id)} confirm="Delete this lesson?">
                      Delete
                    </ActionButton>
                  </span>
                </div>
                <p className="whitespace-pre-wrap text-sm text-gray-800">{l.content}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Add a lesson</CardTitle>
            <CardDescription>Short and specific works best. One rule per lesson.</CardDescription>
          </CardHeader>
          <CardContent>
            <ActionForm action={addLearningAction.bind(null, site.id)} submitLabel="Save lesson">
              <Field label="For">
                <Select name="scope" defaultValue="business">
                  <option value="business">Everyone (business fact)</option>
                  <option value="writing">Writer</option>
                  <option value="qa">QA</option>
                  <option value="research">Research and audit</option>
                </Select>
              </Field>
              <Field label="Lesson">
                <Textarea name="content" rows={5} placeholder="Our best customers run 10-50 person companies. Write for owners who do payroll themselves." />
              </Field>
            </ActionForm>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
