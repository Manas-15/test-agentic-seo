import Link from "next/link";
import { desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireSite } from "@/lib/auth";
import { stopJobAction } from "@/app/actions";
import { ActionButton, AutoRefresh } from "@/components/forms";
import { creditsSpentIn } from "@/lib/usage-queries";
import { customerJobLog } from "@/lib/job-log";
import { creditBalance } from "@/lib/billing/credits";
import { Empty, timeAgo } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { LocalLog, LocalTime } from "@/components/local-time";
import { JOB_LABEL } from "@/lib/job-labels";

const LABEL: Record<string, string> = JOB_LABEL;

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  queued: { label: "queued", className: "bg-muted text-muted-foreground" },
  running: { label: "running", className: "bg-sky-50 text-sky-700" },
  done: { label: "done", className: "bg-emerald-50 text-emerald-700" },
  failed: { label: "failed", className: "bg-red-50 text-red-700" },
  cancelled: { label: "stopped", className: "bg-amber-50 text-amber-800" },
};

function JobBadge({ status }: { status: string }) {
  const b = STATUS_BADGE[status] ?? { label: status, className: "bg-muted text-muted-foreground" };
  return <Badge className={b.className}>{b.label}</Badge>;
}

export default async function Activity({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Promise<{ job?: string; view?: string }> }) {
  const { siteId } = await params;
  const { job: jobId, view } = await searchParams;
  const { site, user } = await requireSite(siteId);
  // This page is for the signed-in customer, whatever roles the account has. Customers pay in credits, so they see credits.
  // Tokens and models are only shown in the admin area (/admin/usage), after the admin sign-in.
  const db = await getDb();
  const jobs = await db.select().from(schema.jobs).where(eq(schema.jobs.siteId, site.id)).orderBy(desc(schema.jobs.createdAt)).limit(40);
  const selected = jobs.find((j) => j.id === jobId) ?? jobs[0];
  // Opened from Recents in the sidebar: show only that run, without the list of all runs.
  const only = view === "job" && jobs.some((j) => j.id === jobId);
  const active = jobs.some((j) => j.status === "queued" || j.status === "running");
  const credits = await creditsSpentIn(db, site.id, jobs.map((j) => ({ id: j.id, from: j.startedAt, to: j.finishedAt })));
  // Jobs that work on a ticket show its title under the job name.
  const ticketIds = [...new Set(jobs.map((j) => j.payload.ticketId).filter((x): x is string => typeof x === "string"))];
  const ticketTitles = new Map(
    ticketIds.length
      ? (await db.select({ id: schema.tickets.id, number: schema.tickets.number, title: schema.tickets.title }).from(schema.tickets).where(inArray(schema.tickets.id, ticketIds))).map((t) => [t.id, `#${t.number} ${t.title}`] as const)
      : [],
  );
  const ticketOf = (j: { payload: Record<string, unknown> }) => (typeof j.payload.ticketId === "string" ? ticketTitles.get(j.payload.ticketId) : undefined);
  const balance = await creditBalance(db, user.id);

  return (
    <div className="space-y-6">
      <AutoRefresh active={active} ms={2500} />
      {only ? (
        <Link href={`/sites/${site.id}/activity`} className="inline-block text-sm font-medium text-brand-700 hover:underline">
          ← All activity
        </Link>
      ) : (
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Activity log</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Every job the app has run for this site, and whether it worked. Click a job to see what happened.</p>
        <p className="mt-1 text-sm text-muted-foreground">Every agent run with its full log.</p>
      </div>
      )}

      {jobs.length === 0 ? (
        <Card>
          <CardContent className="py-10">
            <Empty>No agent runs yet.</Empty>
          </CardContent>
        </Card>
      ) : (
        <div className={only ? "" : "grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]"}>
          {!only && <div className="space-y-2 p-1.5 pr-3 lg:sticky lg:top-4 lg:max-h-[calc(100vh-8rem)] lg:overflow-y-auto">
            {jobs.map((j) => {
              const isSelected = j.id === selected?.id;
              return (
                <Link key={j.id} href={`?job=${j.id}`} className="block">
                  <Card size="sm" className={cn("transition-shadow hover:shadow-sm", isSelected && "ring-brand-400")}>
                    <CardContent className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">{LABEL[j.type] ?? j.type}</span>
                        <JobBadge status={j.status} />
                      </div>
                      {ticketOf(j) && <p className="truncate text-xs text-foreground/80">{ticketOf(j)}</p>}
                      <div className="flex justify-between gap-2 text-xs text-muted-foreground">
                        <span>
                          {j.trigger === "schedule" ? "Scheduled" : "Manual"} · {timeAgo(j.createdAt)}
                        </span>
                        {credits.has(j.id) && (
                          <span className="tabular-nums" title="Credits this run used">
                            {credits.get(j.id)} credit{credits.get(j.id) === 1 ? "" : "s"}
                          </span>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>}

          {selected && (
            <Card className="min-w-0">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  {LABEL[selected.type] ?? selected.type} <JobBadge status={selected.status} />
                </CardTitle>
                {ticketOf(selected) && <p className="text-sm font-medium">{ticketOf(selected)}</p>}
                <CardDescription>
                  Queued <LocalTime iso={new Date(selected.createdAt).toISOString()} mode="datetime" />
                  {selected.startedAt && <> · started <LocalTime iso={new Date(selected.startedAt).toISOString()} /></>}
                  {selected.finishedAt && <> · finished <LocalTime iso={new Date(selected.finishedAt).toISOString()} /></>}
                </CardDescription>
                <CardAction className="flex items-center gap-3">
                  {typeof selected.payload.ticketId === "string" && (
                    <Link className="text-xs text-brand-700 underline" href={`/sites/${site.id}/tickets/${selected.payload.ticketId}`}>
                      Open ticket
                    </Link>
                  )}
                  {(selected.status === "queued" || selected.status === "running") && (
                    <ActionButton
                      variant="danger"
                      allowWhileBusy
                      run={stopJobAction.bind(null, site.id, selected.id)}
                      confirm={
                        selected.status === "running"
                          ? "Stop this agent? It stops after its current step. Work saved before that is kept."
                          : "Remove this job from the queue?"
                      }
                    >
                      Stop
                    </ActionButton>
                  )}
                </CardAction>
              </CardHeader>
              <CardContent className="space-y-4">
                {selected.error && (
                  <p className={cn("rounded-lg px-3 py-2 text-sm", selected.status === "cancelled" ? "bg-amber-50 text-amber-800" : "bg-red-50 text-red-700")}>
                    {selected.error}
                    {selected.status === "cancelled" && !selected.finishedAt && " The agent stops after its current step..."}
                  </p>
                )}
                {credits.has(selected.id) && (
                  <p className="rounded-lg border px-3 py-2 text-sm">
                    This run used <span className="font-semibold tabular-nums">{credits.get(selected.id)}</span> credit{credits.get(selected.id) === 1 ? "" : "s"}.{" "}
                    <span className="text-muted-foreground">
                      You have <span className="tabular-nums">{balance}</span> credit{balance === 1 ? "" : "s"} left.
                    </span>
                  </p>
                )}
                <pre className="max-h-[600px] overflow-auto rounded-lg bg-zinc-950 p-3 font-mono text-xs leading-relaxed text-zinc-100">
                  {customerJobLog(selected.log) ? (
                    <LocalLog log={customerJobLog(selected.log)} startedAt={new Date(selected.startedAt ?? selected.createdAt).toISOString()} />
                  ) : selected.status === "queued" ? "Waiting for the worker..." : "No log."}
                </pre>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
