import { daysAgo } from "@/lib/time";
import Link from "next/link";
import { and, asc, desc, eq, gt, inArray, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Ticket } from "@/db/schema";
import { requireSite } from "@/lib/auth";
import { createTicketAction, refreshAllBriefsAction } from "@/app/actions";
import { ActionButton, ActionForm, AutoRefresh } from "@/components/forms";
import { Field, Input, Select, Textarea, TYPE_LABEL, timeAgo, StatusBadge } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { urlPath } from "@/lib/integrations/sitemap";
import { isPageUrl } from "@/lib/agents/content-context";
import { PublishedDropZone, ReadyDragCard } from "@/components/board-dnd";
import { X } from "lucide-react";

// Board columns follow the workflow. Cards are not dragged, except from Ready to Published: that publishes the article at its Page to improve address.
const COLUMNS: { title: string; statuses: string[]; hint: string; dot: string }[] = [
  { title: "To do", statuses: ["todo", "backlog"], hint: "Waiting for the writer", dot: "bg-sky-500" },
  { title: "In progress", statuses: ["writing", "qa", "rewrite", "publishing"], hint: "Writer and QA at work", dot: "bg-sky-500" },
  { title: "Ready", statuses: ["ready"], hint: "Passed QA, not live yet", dot: "bg-brand-500" },
  { title: "Needs your decision", statuses: ["needs_human"], hint: "QA kept failing or technical", dot: "bg-amber-500" },
  { title: "Published", statuses: ["published"], hint: "Last 30 days", dot: "bg-emerald-500" },
  { title: "Cancelled", statuses: ["cancelled"], hint: "Set aside. Open one to bring it back", dot: "bg-gray-400" },
];

function TicketCard({ t, siteId, openNotes }: { t: Ticket; siteId: string; openNotes: number }) {
  const address = t.publishedUrl ?? t.targetUrl;
  // The home page ("/") says nothing, so it counts as no path.
  const rawPath = address ? urlPath(address) : null;
  const path = rawPath && rawPath !== "/" ? rawPath : null;
  return (
    <Link href={`/sites/${siteId}/tickets/${t.id}`} className="group block" draggable={false}>
      <Card size="sm" className="gap-2 transition-shadow group-hover:shadow-md group-hover:ring-brand-200">
        <CardContent className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="tabular-nums">#{t.number}</span>
            <span className="flex gap-1">
              {t.priority === 1 && <Badge className="bg-red-50 text-red-700">High</Badge>}
              <Badge variant="secondary">{TYPE_LABEL[t.type] ?? t.type}</Badge>
            </span>
          </div>
          <div className="font-medium leading-snug text-gray-900">{t.title}</div>
          {/* The page this article is for (or went live at), so the card says which page it is. New articles have no address until they are published. */}
          {/* One line: the path when there is a real one, else the search phrase. */}
          <div className="truncate text-xs text-muted-foreground">{path ?? t.keyword}</div>
          <div className="flex items-center justify-between pt-1">
            <StatusBadge status={t.status} />
            <span className="text-xs text-muted-foreground">{timeAgo(t.updatedAt)}</span>
          </div>
          {openNotes > 0 && (
            <p className="text-xs font-medium text-amber-700">
              {openNotes} open review note{openNotes === 1 ? "" : "s"}
            </p>
          )}
          {t.lastError && <p className="line-clamp-2 text-xs text-red-600">{t.lastError}</p>}
        </CardContent>
      </Card>
    </Link>
  );
}

export default async function Board({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Promise<{ cancelled?: string; q?: string }> }) {
  const { siteId } = await params;
  const sp = await searchParams;
  const showCancelled = sp.cancelled === "1";
  const q = (sp.q ?? "").trim();
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const since = daysAgo(30);
  const allTickets = await db
    .select()
    .from(schema.tickets)
    .where(
      and(
        eq(schema.tickets.siteId, site.id),
        or(inArray(schema.tickets.status, ["todo", "backlog", "writing", "qa", "rewrite", "publishing", "ready", "needs_human", "cancelled"]), gt(schema.tickets.completedAt, since)),
      ),
    )
    .orderBy(asc(schema.tickets.priority), desc(schema.tickets.score), desc(schema.tickets.updatedAt));
  // Phase 1: the board shows blog articles and listicles only. Page tickets stay in the database and come back in phase 2.
  const tickets = allTickets.filter((t) => !isPageUrl(t.targetUrl));
  const noteCounts = await db
    .select({ ticketId: schema.reviewNotes.ticketId, n: sql<number>`count(*)`.mapWith(Number) })
    .from(schema.reviewNotes)
    .where(and(eq(schema.reviewNotes.siteId, site.id), eq(schema.reviewNotes.status, "open")))
    .groupBy(schema.reviewNotes.ticketId);
  const openNotes = new Map(noteCounts.map((c) => [c.ticketId, c.n]));
  // Ignores case and separators, so "use case", "use-case" and "/use-cases" all find the same articles.
  const squash = (v: string) => v.toLowerCase().replace(/[\s\-_/]+/g, "");
  const needle = squash(q);
  // Search matches the article's name, keyword, or the path of its page (/blog/profound).
  const shown = needle
    ? tickets.filter((t) => [t.title, t.keyword, t.targetUrl ? urlPath(t.targetUrl) : "", t.publishedUrl ? urlPath(t.publishedUrl) : ""].some((v) => squash(v).includes(needle)))
    : tickets;
  const cancelledCount = tickets.filter((t) => t.status === "cancelled").length;
  // Cancelled articles are set aside, so their column is hidden until asked for.
  const columns = showCancelled ? COLUMNS : COLUMNS.filter((c) => c.title !== "Cancelled");
  const active = tickets.some((t) => ["writing", "qa", "rewrite", "publishing"].includes(t.status));

  return (
    <div className="space-y-6">
      <AutoRefresh active={active} ms={4000} />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Content</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Every article the app plans, from idea to published. It adds new ones from weekly research and audits. Open one to see its brief, drafts and quality reports. Articles in Needs your decision need you.
          </p>
        </div>
        {tickets.some((t) => ["todo", "backlog", "needs_human"].includes(t.status)) && (
          <ActionButton
            size="md"
            run={refreshAllBriefsAction.bind(null, site.id)}
            confirm="Rewrite the briefs of all To do and Needs your decision articles with the current settings? Use this after you change product facts, buttons or the business profile."
          >
            Rewrite briefs with current settings
          </ActionButton>
        )}
      </div>

      <div className="flex flex-col gap-3 md:flex-row md:items-start">
      <details className="rounded-xl border bg-card md:flex-[3]">
        <summary className="flex h-11 cursor-pointer items-center px-4 text-sm font-medium">+ Add an article by hand</summary>
        <div className="border-t p-4">
          <ActionForm action={createTicketAction.bind(null, site.id)} submitLabel="Create article">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Target keyword *">
                <Input name="keyword" required placeholder="payroll software for small business" />
              </Field>
              <Field label="Working title">
                <Input name="title" placeholder="Leave empty to use the keyword" />
              </Field>
              <Field label="Type">
                <Select name="type" defaultValue="new_content">
                  {Object.entries(TYPE_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Priority">
                <Select name="priority" defaultValue="2">
                  <option value="1">High</option>
                  <option value="2">Medium</option>
                  <option value="3">Low</option>
                </Select>
              </Field>
              <Field label="Existing URL (for refresh tickets)">
                <Input name="targetUrl" placeholder="https://..." />
              </Field>
            </div>
            <Field label="Brief" help="Leave empty and the brief agent writes one from live SERP data.">
              <Textarea name="brief" rows={4} />
            </Field>
          </ActionForm>
        </div>
      </details>
      <form method="get" className="relative h-11 md:flex-[2]">
        {showCancelled && <input type="hidden" name="cancelled" value="1" />}
        <Input name="q" defaultValue={q} placeholder="Search by article name or path, e.g. /blog/profound" aria-label="Search articles" className="h-full bg-white pr-10" />
        {q && (
          <Link href={showCancelled ? "?cancelled=1" : "?"} aria-label="Clear search" title="Clear search" className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
            <X className="size-4" />
          </Link>
        )}
      </form>
      </div>

      <div className="flex justify-end">
        <Link href={showCancelled ? `/sites/${site.id}/board` : `/sites/${site.id}/board?cancelled=1`} className="text-sm text-brand-700 underline">
          {showCancelled ? "Hide cancelled articles" : `Show cancelled articles (${cancelledCount})`}
        </Link>
      </div>

      <div className={cn("grid gap-4", showCancelled ? "lg:grid-cols-6" : "lg:grid-cols-5")}>
        {columns.map((col) => {
          const items = shown.filter((t) => col.statuses.includes(t.status));
          // Every column: most recent first, so a new ticket or the article that changed last is on top.
          const at = (t: (typeof tickets)[number]) => (col.title === "Published" ? (t.completedAt ?? t.updatedAt) : t.updatedAt).getTime();
          items.sort((a, b) => at(b) - at(a));
          const column = (
            <Card key={col.title} size="sm" className="h-full min-w-0 bg-muted/50">
              <CardHeader className="pb-0">
                <CardTitle className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2">
                    <span className={cn("size-2 rounded-full", col.dot)} aria-hidden />
                    {col.title}
                  </span>
                  <Badge variant="outline" className="tabular-nums">
                    {items.length}
                  </Badge>
                </CardTitle>
                <p className="text-xs text-muted-foreground">{col.hint}</p>
              </CardHeader>
              <CardContent className="space-y-3">
                {items.length === 0 && <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">{col.title === "Published" ? "Drag a Ready card here" : "Nothing here"}</p>}
                {items.map((t) => {
                  const card = <TicketCard key={t.id} t={t} siteId={site.id} openNotes={openNotes.get(t.id) ?? 0} />;
                  return t.status === "ready" ? (
                    <ReadyDragCard key={t.id} ticketId={t.id}>
                      {card}
                    </ReadyDragCard>
                  ) : (
                    card
                  );
                })}
              </CardContent>
            </Card>
          );
          return col.title === "Published" ? (
            <PublishedDropZone key={col.title} siteId={site.id}>
              {column}
            </PublishedDropZone>
          ) : (
            column
          );
        })}
      </div>
    </div>
  );
}
