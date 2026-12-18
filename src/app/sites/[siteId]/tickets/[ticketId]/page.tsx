import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireSite } from "@/lib/auth";
import { appUrl, markdownToHtml, publicAssetUrl, resolveAssets } from "@/lib/publishers/render";
import { ReviewArticle, ReviewScope, ReviewSheet, ReviewToolbar, ReviewTriggers } from "@/components/review";
import { decryptSecrets } from "@/lib/crypto";
import { githubInstallationRepos } from "@/lib/integrations/github-app";
import { createArticlePullRequestAction, createPagePullRequestAction } from "@/app/actions";
import { PageFileMapping } from "@/components/page-file-mapping";
import { isPageUrl } from "@/lib/agents/content-context";
import { pageFileFor } from "@/lib/integrations/page-files";
import { getCmsType, withDefaults } from "@/lib/site-config";
import { suggestFixes } from "@/lib/qa/suggest";
import {
  addLearningAction,
  addTeamNoteAction,
  createReviewLinkAction,
  deleteNoteAction,
  noteToLessonAction,
  reviseWithNotesAction,
  revokeReviewLinkAction,
  setNoteStatusAction,
  summarizeNotesAction,
  markPublishedAction,
  refreshBriefAction,
  proposeFactsAction,
  rerunQaAction,
  saveApprovedFactsAction,
  runTicketAction,
  saveDraftAction,
  setArticleCoverAction,
  setTicketStatusAction,
  stopTicketJobsAction,
  updateTicketAction,
} from "@/app/actions";
import { ActionButton, ActionForm, AutoRefresh } from "@/components/forms";
import { NeedsActionBadge } from "@/components/needs-action-badge";
import { Field, Input, Select, STATUS_META, StatusBadge, Textarea, TYPE_LABEL, timeAgo } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { QaReportDialog } from "@/components/qa-report-dialog";
import { HeaderDialog } from "@/components/header-dialog";
import { CoverPicker } from "@/components/cover-picker";
import { DraftEditor } from "@/components/draft-editor";
import { DraftTemplates } from "@/components/draft-templates";
import { FirstRunGuide } from "@/components/first-run-guide";
import { NextStep } from "@/components/next-step";
import { VersionPicker } from "@/components/version-picker";
import { ArticleExport } from "@/components/article-export";
import { PublishPanel } from "@/components/publish-panel";
import { publisherFor } from "@/lib/publishers";
import { publishTicketAction } from "../../publishing/actions";

function lines(text: string): string[] {
  return text.split(String.fromCharCode(10)).map((l) => l.trim()).filter(Boolean);
}

export default async function TicketPage({
  params,
  searchParams,
}: {
  params: Promise<{ siteId: string; ticketId: string }>;
  searchParams: Promise<{ v?: string }>;
}) {
  const { siteId, ticketId } = await params;
  const { v } = await searchParams;
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const [ticket] = await db
    .select()
    .from(schema.tickets)
    .where(and(eq(schema.tickets.id, ticketId), eq(schema.tickets.siteId, site.id)))
    .limit(1);
  if (!ticket) notFound();

  const versions = await db
    .select()
    .from(schema.articles)
    .where(eq(schema.articles.ticketId, ticket.id))
    .orderBy(desc(schema.articles.version));
  const article = versions.find((a) => a.id === v) ?? versions[0];
  // "Create PR on <repo>" shows only when GitHub is connected and exactly one repository is picked.
  const githubApp = site.secrets ? decryptSecrets(site.secrets).githubApp : undefined;
  const githubRepos = githubApp ? await githubInstallationRepos(githubApp.installationId).catch(() => null) : null;
  const githubRepo = githubRepos?.names.length === 1 ? githubRepos.names[0] : null;
  // Newest first: a draft can be checked again ("Run QA again"), and the latest report counts.
  const reports = await db.select().from(schema.qaReports).where(eq(schema.qaReports.ticketId, ticket.id)).orderBy(desc(schema.qaReports.createdAt));
  const qa = article ? reports.find((r) => r.articleId === article.id) : undefined;
  const fixes =
    article && qa && !qa.passed
      ? suggestFixes({
          title: article.title,
          keyword: ticket.keyword,
          metaTitle: article.metaTitle,
          metaDescription: article.metaDescription,
          bodyMarkdown: article.bodyMarkdown,
          docUrls: lines(withDefaults(site.config).business.docPages).filter((u) => u.startsWith("http")),
          ctaUrls: withDefaults(site.config).ctas.map((c) => c.url),
          bannedPhrases: lines(withDefaults(site.config).business.bannedPhrases.split(",").join(String.fromCharCode(10))),
          failedIds: qa.checks.filter((c) => !c.passed).map((c) => c.id),
        })
      : [];
  const jobs = await db
    .select()
    .from(schema.jobs)
    .where(
      and(
        eq(schema.jobs.siteId, site.id),
        inArray(schema.jobs.status, ["queued", "running"]),
        sql`${schema.jobs.payload}->>'ticketId' = ${ticket.id}`,
      ),
    );
  const busy = jobs.length > 0 || ["writing", "qa", "rewrite", "publishing"].includes(ticket.status);
  const cms = getCmsType(site.cmsType);
  const notes = await db
    .select()
    .from(schema.reviewNotes)
    .where(eq(schema.reviewNotes.ticketId, ticket.id))
    .orderBy(asc(schema.reviewNotes.createdAt));
  const [link] = await db
    .select()
    .from(schema.reviewLinks)
    .where(and(eq(schema.reviewLinks.ticketId, ticket.id), isNull(schema.reviewLinks.revokedAt)))
    .limit(1);
  const libraryImages = await db
    .select({ id: schema.assets.id, alt: schema.assets.alt })
    .from(schema.assets)
    .where(and(eq(schema.assets.siteId, site.id), eq(schema.assets.library, true)))
    .orderBy(desc(schema.assets.createdAt))
    .limit(60);
  const sendsToCms = cms.id !== "manual" && Boolean(publisherFor(site));
  const hasSideCards = ticket.status === "ready" || (ticket.type === "technical" && ticket.status !== "published");
  // The cover (images[0]) is not written into the body text, so show it at the top of the draft when the body does not use it.
  const cover = article?.images[0];
  const coverMarkdown = cover?.assetId && !article?.bodyMarkdown.includes(`asset:${cover.assetId}`) ? `![${cover.alt.replace(/[[\]\n]/g, " ")}](asset:${cover.assetId})\n\n` : "";
  const html = article ? markdownToHtml(resolveAssets(coverMarkdown + article.bodyMarkdown, (id) => `/api/assets/${id}`)) : "";
  const currentPassed = article && article.id === ticket.currentArticleId && qa?.passed;
  const isWritable = ticket.type !== "technical";
  // What Search Console says about this page now, shown next to "Improve this article again" (the rewrite reads the same numbers first).
  let perfLine = "";
  if (ticket.status === "published" && ticket.targetUrl) {
    // The 28-day window is computed in the database (UTC), so the render does not read the clock.
    const since = sql<string>`to_char((now() AT TIME ZONE 'utc')::date - 28, 'YYYY-MM-DD')`;
    const rows = await db
      .select()
      .from(schema.gscDaily)
      .where(and(eq(schema.gscDaily.siteId, site.id), eq(schema.gscDaily.page, ticket.targetUrl), gte(schema.gscDaily.date, since)));
    const imp = rows.reduce((n, r) => n + r.impressions, 0);
    const clk = rows.reduce((n, r) => n + r.clicks, 0);
    const pos = imp ? rows.reduce((n, r) => n + (r.position ?? 0) * r.impressions, 0) / imp : null;
    if (rows.length) perfLine = ` Last 28 days in Google: ${imp} impressions, ${clk} clicks${pos ? `, average position ${pos.toFixed(1)}` : ""}. The writer checks these numbers first and rewrites to fix what they show.`;
  }
  const openNotes = notes.filter((n) => n.status === "open").length;
  // The newest draft decides what to do next, even when an older version is open on screen.
  const latest = versions[0];
  const latestQa = latest ? reports.find((r) => r.articleId === latest.id) : undefined;
  const latestFailed = !!latestQa && !latestQa.passed;
  const isQaError = !!ticket.lastError?.startsWith("QA failed");
  // After the writer's automatic tries, lastError lists each open item with why it is still open and what to do. Show those instead of the raw report.
  const [qaErrorHead, ...qaErrorItems] = isQaError ? ticket.lastError!.split("\n") : [];
  const mustFix = latestQa ? [...latestQa.checks.filter((c) => !c.passed && c.critical).map((c) => c.label), ...latestQa.criticalFails] : [];

  const teamNotes = notes.map((n) => ({ ...n, createdAt: n.createdAt.toISOString() }));
  return (
    <ReviewScope
      notes={teamNotes}
      mode="team"
      currentVersion={versions[0]?.version ?? null}
      addNote={addTeamNoteAction.bind(null, site.id, ticket.id)}
      setStatus={setNoteStatusAction.bind(null, site.id)}
      toLesson={noteToLessonAction.bind(null, site.id)}
      deleteNote={deleteNoteAction.bind(null, site.id)}
    >
    <div className="space-y-6">
      <AutoRefresh active={busy} ms={3000} />

      {/* Header: what this article is, where it stands, and what to do next */}
      <Card>
        <CardContent className="space-y-4">
          <div className="min-w-0 space-y-2">
            <Link href={`/sites/${site.id}/board`} className="inline-block text-sm text-brand-700 hover:underline">
              ← All articles
            </Link>
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span className="tabular-nums">#{ticket.number}</span>
              {ticket.status === "needs_human" && latestQa && latest ? (
                <NeedsActionBadge qa={latestQa} version={latest.version} siteId={site.id} label={STATUS_META.needs_human.label} facts={{ propose: proposeFactsAction.bind(null, site.id), save: saveApprovedFactsAction.bind(null, site.id, ticket.id) }}>
                  <ActionButton variant="primary" size="md" run={runTicketAction.bind(null, site.id, ticket.id, "pipeline")}>
                    Rewrite the article
                  </ActionButton>
                  <ActionButton size="md" run={rerunQaAction.bind(null, site.id, ticket.id)}>
                    Check quality again
                  </ActionButton>
                </NeedsActionBadge>
              ) : (
                <StatusBadge status={ticket.status} />
              )}
              <Badge variant="secondary">{TYPE_LABEL[ticket.type] ?? ticket.type}</Badge>
              {ticket.priority === 1 && <Badge className="bg-red-50 text-red-700">High priority</Badge>}
              <span className="text-xs">Found by {ticket.source}</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight">{ticket.title}</h1>
            <p className="text-sm text-muted-foreground">
              Main search phrase: <strong className="text-foreground">{ticket.keyword}</strong>
              {ticket.secondaryKeywords.length > 0 && (
                <span title={ticket.secondaryKeywords.join(", ")}>
                  {" "}
                  · also covers: {ticket.secondaryKeywords.slice(0, 3).join(", ")}
                  {ticket.secondaryKeywords.length > 3 && ` +${ticket.secondaryKeywords.length - 3} more`}
                </span>
              )}
            </p>
            {ticket.targetUrl && (
              <p className="truncate text-sm text-muted-foreground">
                Page to improve:{" "}
                <a className="text-brand-700 underline" href={ticket.targetUrl} target="_blank" rel="noreferrer">
                  {ticket.targetUrl}
                </a>
              </p>
            )}
            {ticket.publishedUrl && (
              <p className="truncate text-sm text-green-700">
                Live at:{" "}
                <a className="underline" href={ticket.publishedUrl} target="_blank" rel="noreferrer">
                  {ticket.publishedUrl}
                </a>
              </p>
            )}
          </div>

          {/* One box that says what to do next. */}
          {busy ? (
            <NextStep
              tone="busy"
              title="The writer is working on this"
              body={
                <>
                  This page updates by itself. It usually takes a few minutes.{" "}
                  {jobs.length > 0 && (
                    <Link className="underline" href={`/sites/${site.id}/activity?job=${jobs[0].id}`}>
                      See what the app is doing
                    </Link>
                  )}
                </>
              }
            >
              <ActionButton
                variant="danger"
                run={stopTicketJobsAction.bind(null, site.id, ticket.id)}
                allowWhileBusy
                confirm="Stop the writer? It stops after its current step. Work saved before that is kept."
              >
                Stop
              </ActionButton>
            </NextStep>
          ) : ticket.status === "published" ? (
            <NextStep tone="good" title="This article is live" body={`You can leave it, or ask the writer to improve it with fresh data.${perfLine}`}>
              {isWritable && (
                <ActionButton size="md" run={runTicketAction.bind(null, site.id, ticket.id, "pipeline")} confirm="Write a new version of this published article?">
                  Improve this article again
                </ActionButton>
              )}
            </NextStep>
          ) : !isWritable ? (
            <NextStep tone="action" title="A person needs to fix this" body="The writer cannot do this one. Make the change on your website, then use Mark done on the right.">
              {ticket.targetUrl && (
                <a className="text-sm font-medium text-brand-700 underline" href={ticket.targetUrl} target="_blank" rel="noreferrer">
                  Open the page
                </a>
              )}
            </NextStep>
          ) : !latest ? (
            <NextStep tone="action" title="No draft yet" body="Click the button and the writer starts. You will have a draft in a few minutes. You can also leave it and the writer picks it up on schedule.">
              <ActionButton variant="primary" size="md" run={runTicketAction.bind(null, site.id, ticket.id, "pipeline")}>
                Write the article
              </ActionButton>
            </NextStep>
          ) : latestFailed ? (
            <NextStep
              tone="warn"
              title="The draft is not ready to publish yet"
              body={
                isQaError
                  ? qaErrorItems.length
                    ? qaErrorHead
                    : `The writer tried more than once and the quality check still found problems (score ${latestQa?.score ?? "?"} of 40). These are the main ones:`
                  : "The quality check found problems (score " + (latestQa?.score ?? "?") + " of 40). These are the main ones:"
              }
              items={isQaError && qaErrorItems.length ? qaErrorItems : [...mustFix.slice(0, 4), ...(mustFix.length > 4 ? [`and ${mustFix.length - 4} more`] : [])]}
            >
              <ActionButton variant="primary" size="md" run={runTicketAction.bind(null, site.id, ticket.id, "pipeline")}>
                Rewrite the article
              </ActionButton>
              <QaReportDialog qa={latestQa ?? null} version={latest.version} siteId={site.id} suggestions={latest.id === article?.id ? fixes : []} label="See how to fix each item" />
              <span className="text-xs text-muted-foreground">Or open Edit draft below and fix it yourself.</span>
            </NextStep>
          ) : ticket.status === "ready" || latestQa?.passed ? (
            <NextStep
              tone="good"
              title="The draft passed the quality check"
              body={
                cms.id === "manual"
                  ? "Read it once. Then use Copy or download, paste it into your website, and add the live link in the box on the right."
                  : "Read it once. If you want others to look, use Share for review."
              }
            />
          ) : (
            <NextStep tone="action" title="Check the draft before you publish" body="The quality check has not run on the latest version yet.">
              <ActionButton variant="primary" size="md" run={rerunQaAction.bind(null, site.id, ticket.id)}>
                Check quality
              </ActionButton>
            </NextStep>
          )}

          {ticket.lastError && !isQaError && !busy && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              Something went wrong: {ticket.lastError}
            </p>
          )}

          {/* Everyday tools: review, export, quality. Rare actions are under More. */}
          <div className="flex flex-wrap items-center gap-2">
            <ReviewTriggers />
            {article && (
              <ArticleExport
                articleId={article.id}
                slug={article.slug}
                markdown={resolveAssets(article.bodyMarkdown, publicAssetUrl)}
                github={{
                  repo: githubRepo,
                  settingsHref: `/sites/${site.id}/settings/integrations`,
                  openPullRequest: (isPageUrl(ticket.targetUrl) ? createPagePullRequestAction : createArticlePullRequestAction).bind(null, site.id, article.id),
                  openPr: ticket.githubPr?.state === "open" && ticket.githubPr.repo === githubRepo ? { number: ticket.githubPr.number } : null,
                }}
              />
            )}
            {article && githubRepo && isPageUrl(ticket.targetUrl) && ticket.targetUrl && (
              <div className="w-full">
                <PageFileMapping siteId={site.id} targetUrl={ticket.targetUrl} initial={pageFileFor(withDefaults(site.config).githubPageFiles, ticket.targetUrl)} />
              </div>
            )}
            {ticket.githubPr && (
              <p className="w-full text-sm text-muted-foreground">
                GitHub pull request{" "}
                <a href={ticket.githubPr.url} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-2">
                  #{ticket.githubPr.number}
                </a>{" "}
                ({ticket.githubPr.state === "open" ? "open, waiting for review" : ticket.githubPr.state === "merged" ? "merged" : "closed without merging"}).
                {ticket.githubPr.state === "merged" && " The page is marked Published."}
              </p>
            )}
            {article && <QaReportDialog qa={qa ?? null} version={article.version} siteId={site.id} suggestions={fixes} />}
          </div>

          {!busy && (
            <div className="rounded-lg border border-dashed px-3 py-2">
              <p className="mb-2 text-sm font-medium text-gray-700">Other actions</p>
              <div className="flex flex-wrap items-center gap-2">
                {isWritable && ticket.status !== "published" && latest && !latestFailed && (
                  <ActionButton size="md" run={runTicketAction.bind(null, site.id, ticket.id, "pipeline")} confirm="Write a new version? Your current draft stays in the version list.">
                    Rewrite the article
                  </ActionButton>
                )}
                {versions.length > 0 && ticket.status !== "published" && (
                  <ActionButton size="md" run={rerunQaAction.bind(null, site.id, ticket.id)}>
                    Check quality again
                  </ActionButton>
                )}
                {!["backlog", "published", "cancelled"].includes(ticket.status) && (
                  <ActionButton size="md" run={setTicketStatusAction.bind(null, site.id, ticket.id, "backlog")}>
                    Do this later
                  </ActionButton>
                )}
                {["backlog", "cancelled", "needs_human"].includes(ticket.status) && (
                  <ActionButton size="md" run={setTicketStatusAction.bind(null, site.id, ticket.id, "todo")}>
                    Put on my to-do list
                  </ActionButton>
                )}
                <HeaderDialog
                  variant="ghost"
                  label="Teach the app"
                  title="Teach the app"
                  description="Tell the app what to do differently. It remembers this for every future article on this site."
                >
                  <ActionForm action={addLearningAction.bind(null, site.id)} submitLabel="Save lesson">
                    <input type="hidden" name="ticketId" value={ticket.id} />
                    <Field label="Who should learn this?">
                      <Select name="scope" defaultValue="writing">
                        <option value="writing">The writer</option>
                        <option value="qa">The quality check</option>
                        <option value="research">Research and site audits</option>
                        <option value="business">Everyone (a fact about your business)</option>
                      </Select>
                    </Field>
                    <Field label="What should it know?">
                      <Textarea name="content" rows={3} placeholder="Our customers are HR managers, not accountants. Avoid tax jargon." />
                    </Field>
                  </ActionForm>
                </HeaderDialog>
                <HeaderDialog variant="ghost" label="Why this article" title="Why this article was suggested" description="The data behind this suggestion. Useful for developers and SEO specialists.">
                  <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-lg bg-muted/50 p-3 text-xs text-gray-700">
                    {JSON.stringify({ ...ticket.evidence, serp: undefined }, null, 2)}
                  </pre>
                </HeaderDialog>
                {ticket.status !== "cancelled" && ticket.status !== "published" && (
                  <ActionButton size="md" variant="danger" run={setTicketStatusAction.bind(null, site.id, ticket.id, "cancelled")} confirm="Cancel this article? It moves to Cancelled and the writer stops working on it. Drafts are kept.">
                    Cancel this article
                  </ActionButton>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <div className={cn("grid gap-6", hasSideCards && "xl:grid-cols-[minmax(0,1fr)_380px]")}>
        {/* Main column: draft and brief in tabs */}
        <div className="min-w-0">
          <Tabs defaultValue="draft" className="gap-4">
            <TabsList className="h-auto flex-wrap">
              <TabsTrigger value="draft">Draft{article ? ` · v${article.version}` : ""}</TabsTrigger>
              <TabsTrigger value="brief">Article outline</TabsTrigger>
            </TabsList>

            <TabsContent value="draft" className="space-y-6">
              <FirstRunGuide />
              {article ? (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex flex-wrap items-center gap-2">
                      Draft
                      <VersionPicker
                        currentId={article.id}
                        versions={versions.map((a, i) => {
                          const r = reports.find((x) => x.articleId === a.id);
                          return { id: a.id, version: a.version, result: r ? (r.passed ? "passed" : "failed") : "unchecked", when: timeAgo(a.createdAt), latest: i === 0 };
                        })}
                      />
                    </CardTitle>
                    <CardDescription>
                      {article.title} · written {timeAgo(article.createdAt)}
                    </CardDescription>
                    <CardAction className="flex gap-2">
                      <CoverPicker options={libraryImages} choose={setArticleCoverAction.bind(null, site.id, article.id)} />
                      {article.id === versions[0]?.id && ticket.status !== "published" && (
                        <HeaderDialog
                          wide
                          label="Edit draft"
                          title="Edit draft"
                          description="Your changes save as a new version, then QA checks it. Older versions stay as they are."
                        >
                          <DraftEditor
                            action={saveDraftAction.bind(null, site.id, ticket.id, article.id)}
                            draft={{
                              title: article.title,
                              excerpt: article.excerpt,
                              metaTitle: article.metaTitle,
                              metaDescription: article.metaDescription,
                              bodyMarkdown: article.bodyMarkdown,
                              faq: article.faq,
                            }}
                            qa={qa ? { score: qa.score, passed: qa.passed, checks: qa.checks } : undefined}
                          />
                        </HeaderDialog>
                      )}
                      <Button variant="outline" size="sm" asChild>
                        <a href={`/preview/articles/${article.id}`} target="_blank" rel="noreferrer">
                          Preview
                        </a>
                      </Button>
                    </CardAction>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {article.images.length > 0 && (cms.id === "manual" || appUrl().includes("localhost")) && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                        {appUrl().includes("localhost") ? (
                          <p className="mb-1 font-medium">
                            The images live in this app at {appUrl()}. If you copy this article into your site, those image links break. Download each image and upload
                            it to your website (or set APP_URL to a public address).
                          </p>
                        ) : (
                          <p className="mb-1 font-medium">If you copy this article by hand, download the images and upload them to your website too.</p>
                        )}
                        <ul className="flex flex-wrap gap-x-4 gap-y-1">
                          {article.images.map((img, i) => (
                            <li key={`${img.assetId}-${i}`}>
                              <a className="underline" href={`/api/assets/${img.assetId}?download=${encodeURIComponent(`${article.slug}-${i + 1}`)}`}>
                                Download image {i + 1}
                              </a>{" "}
                              <span className="text-amber-700">({img.alt.slice(0, 50)})</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <details className="rounded-lg bg-muted/50 p-3 text-sm">
                      <summary className="cursor-pointer font-medium">Details for your website (page address, search title, description)</summary>
                      <dl className="mt-3 grid gap-x-4 gap-y-2 text-xs sm:grid-cols-[150px_1fr]">
                        <dt className="text-muted-foreground">Page address</dt>
                        <dd className="font-mono">/{article.slug}</dd>
                        <dt className="text-muted-foreground">Title in Google</dt>
                        <dd>
                          {article.metaTitle}{" "}
                          <span className={article.metaTitle.length > 80 ? "text-red-600" : "text-muted-foreground"}>({article.metaTitle.length} of 60 characters)</span>
                        </dd>
                        <dt className="text-muted-foreground">Description in Google</dt>
                        <dd>
                          {article.metaDescription}{" "}
                          <span className={article.metaDescription.length > 160 ? "text-red-600" : "text-muted-foreground"}>({article.metaDescription.length} of 160 characters)</span>
                        </dd>
                      </dl>
                    </details>
                    {article.notes && (
                      <details className="rounded-lg bg-muted/50 p-3 text-sm">
                        <summary className="cursor-pointer font-medium">What the writer says about this draft</summary>
                        <p className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap text-xs text-muted-foreground">{article.notes}</p>
                      </details>
                    )}

                    <ReviewArticle html={html} title={article.title} />
                    {article.id !== versions[0]?.id && (
                      <p className="text-xs text-amber-700">You are looking at an older version. New notes go on the latest version (v{versions[0]?.version}).</p>
                    )}
                  </CardContent>
                </Card>
              ) : (
                <Card>
                  <CardContent className="py-10 text-center text-sm text-muted-foreground">
                    {isWritable
                      ? "No draft yet. The writer picks this article up on schedule, or use the Write the article button above."
                      : "A person needs to do this one. Fix the issue on your website, then mark it done or cancel it."}
                  </CardContent>
                </Card>
              )}
              {article && isWritable && <DraftTemplates />}
            </TabsContent>

            <TabsContent value="brief">
              <Card>
                <CardHeader>
                  <CardTitle>Article outline</CardTitle>
                  <CardDescription>The plan the writer follows and the quality check tests against. Change it if the article should go a different way.</CardDescription>
                  {!busy && isWritable && ticket.status !== "published" && (
                    <CardAction>
                      <ActionButton run={refreshBriefAction.bind(null, site.id, ticket.id)} confirm="Rebuild this outline with your current settings (product facts, buttons, business profile)?">
                        Rebuild outline with current settings
                      </ActionButton>
                    </CardAction>
                  )}
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="prose-brief" dangerouslySetInnerHTML={{ __html: markdownToHtml(ticket.brief || "_No outline yet._") }} />
                  <details className="rounded-lg border p-4">
                    <summary className="cursor-pointer text-sm font-medium text-brand-700">Edit title, keyword and outline</summary>
                    <div className="mt-4">
                      <ActionForm action={updateTicketAction.bind(null, site.id, ticket.id)}>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label="Title">
                            <Input name="title" defaultValue={ticket.title} />
                          </Field>
                          <Field label="Main search phrase">
                            <Input name="keyword" defaultValue={ticket.keyword} />
                          </Field>
                          <Field label="Existing page address">
                            <Input name="targetUrl" defaultValue={ticket.targetUrl ?? ""} />
                          </Field>
                          <Field label="Priority">
                            <Select name="priority" defaultValue={String(ticket.priority)}>
                              <option value="1">High</option>
                              <option value="2">Medium</option>
                              <option value="3">Low</option>
                            </Select>
                          </Field>
                        </div>
                        <Field label="Outline (Markdown)">
                          <Textarea name="brief" rows={18} defaultValue={ticket.brief} className="font-mono text-xs" />
                        </Field>
                      </ActionForm>
                    </div>
                  </details>
                </CardContent>
              </Card>
            </TabsContent>

          </Tabs>
        </div>

        {/* Side column: publishing steps only. QA, lessons, usage and evidence open from the header. Hidden when empty, so the draft uses the full width. */}
        {hasSideCards && (
        <div className="min-w-0 space-y-6">
          {ticket.status === "ready" && sendsToCms && <PublishPanel ticket={ticket} run={publishTicketAction.bind(null, site.id, ticket.id)} />}
          {ticket.status === "ready" && (
            <Card>
              <CardHeader>
                <CardTitle>{sendsToCms ? "Published it yourself?" : "Mark as published"}</CardTitle>
              </CardHeader>
              <CardContent>
                <ActionForm action={markPublishedAction.bind(null, site.id, ticket.id)} submitLabel="Mark published">
                  <Field label="Live URL">
                    <Input name="publishedUrl" placeholder="https://..." defaultValue={ticket.targetUrl ?? (article ? `${site.siteUrl.replace(/\/$/, "")}/${article.slug}` : "")} />
                  </Field>
                </ActionForm>
              </CardContent>
            </Card>
          )}
          {ticket.type === "technical" && ticket.status !== "published" && (
            <Card>
              <CardHeader>
                <CardTitle>Done the fix?</CardTitle>
              </CardHeader>
              <CardContent>
                <ActionForm action={markPublishedAction.bind(null, site.id, ticket.id)} submitLabel="Mark done">
                  <Field label="Page URL">
                    <Input name="publishedUrl" defaultValue={ticket.targetUrl ?? ""} />
                  </Field>
                </ActionForm>
              </CardContent>
            </Card>
          )}
        </div>
        )}
      </div>
    </div>
    <ReviewSheet
      share={
        <ReviewToolbar
          shareUrl={link ? `${appUrl()}/review/${link.token}` : null}
          openCount={openNotes}
          createLink={createReviewLinkAction.bind(null, site.id, ticket.id)}
          revokeLink={revokeReviewLinkAction.bind(null, site.id, ticket.id)}
          summarize={summarizeNotesAction.bind(null, site.id, ticket.id)}
          revise={reviseWithNotesAction.bind(null, site.id, ticket.id)}
          busy={busy}
        />
      }
    />
    </ReviewScope>
  );
}
