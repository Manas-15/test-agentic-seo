import { and, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireSite } from "@/lib/auth";
import { ActionButton } from "@/components/forms";
import { Card, Empty, PageHeader } from "@/components/ui";
import { CONTENT_AREAS, ARTICLES_PER_REVIEW } from "@/lib/agents/content-review";
import { CREDIT_COST } from "@/lib/credits";
import { createReviewTicketAction, runContentReviewAction } from "./actions";

export const metadata = { title: "Existing articles" };

const ACTION_LABEL = { keep: "Keep as is", refresh: "Refresh", rewrite: "Rewrite" } as const;
const ACTION_CLASS = { keep: "bg-green-100 text-green-800", refresh: "bg-amber-100 text-amber-900", rewrite: "bg-red-100 text-red-800" } as const;
const PRIORITY_LABEL = { 1: "Do first", 2: "Next", 3: "Later" } as const;

function scoreClass(n: number) {
  return n >= 75 ? "text-green-700" : n >= 55 ? "text-amber-700" : "text-red-700";
}

export default async function ExistingArticlesPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const blog = await db
    .select()
    .from(schema.pages)
    .where(and(eq(schema.pages.siteId, site.id), eq(schema.pages.pageType, "blog")))
    .orderBy(sql`${schema.pages.contentScore} asc nulls last`, sql`${schema.pages.impressions} desc`);
  const reviewed = blog.filter((p) => p.contentReview);
  const waiting = blog.length - reviewed.length;
  const avg = reviewed.length ? Math.round(reviewed.reduce((n, p) => n + (p.contentScore ?? 0), 0) / reviewed.length) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Existing articles"
        subtitle={`The AI reads each live article and scores it on intent, depth, structure, voice, accuracy and freshness, then lists the changes that matter. A review costs ${CREDIT_COST.articleReview} credit per article.`}
        actions={
          <ActionButton variant="primary" run={runContentReviewAction.bind(null, site.id, undefined)}>
            {reviewed.length ? "Review more articles" : `Review my top ${ARTICLES_PER_REVIEW} articles`}
          </ActionButton>
        }
      />

      {blog.length === 0 ? (
        <Empty>No blog articles found yet. They come from your sitemap. Open Visibility, then Site health, and click Check my pages, or wait for the next sync.</Empty>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <Card className="p-4">
              <div className="text-xs text-gray-500">Blog articles found</div>
              <div className="text-2xl font-semibold tabular-nums">{blog.length}</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-gray-500">Reviewed</div>
              <div className="text-2xl font-semibold tabular-nums">{reviewed.length}</div>
              <div className="text-xs text-gray-500">{waiting} waiting</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-gray-500">Average score</div>
              <div className={`text-2xl font-semibold tabular-nums ${reviewed.length ? scoreClass(avg) : ""}`}>{reviewed.length ? `${avg}/100` : "-"}</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-gray-500">Need work</div>
              <div className="text-2xl font-semibold tabular-nums">{reviewed.filter((p) => p.contentReview?.action !== "keep").length}</div>
            </Card>
          </div>

          <Card title="Articles, lowest score first">
            <div className="divide-y divide-gray-100">
              {blog.map((p) => {
                const r = p.contentReview;
                return (
                  <details key={p.id} className="group py-2.5">
                    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 text-sm">
                      <span className={`w-12 text-right text-base font-semibold tabular-nums ${r ? scoreClass(p.contentScore ?? 0) : "text-gray-400"}`}>{r ? p.contentScore : "-"}</span>
                      <span className="min-w-0 flex-1 truncate">
                        <span className="font-medium">{p.path}</span>
                        {p.title && <span className="ml-2 text-gray-500">{p.title}</span>}
                      </span>
                      {r ? (
                        <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${ACTION_CLASS[r.action]}`}>{ACTION_LABEL[r.action]}</span>
                      ) : (
                        <span className="text-xs text-gray-500">Not reviewed</span>
                      )}
                      <span className="text-xs text-gray-500">{p.impressions} impressions</span>
                    </summary>
                    <div className="mt-2 space-y-3 pl-[3.75rem] text-sm">
                      {r ? (
                        <>
                          <p>{r.summary}</p>
                          <div className="flex flex-wrap gap-2 text-xs text-gray-600">
                            {CONTENT_AREAS.map((a) => (
                              <span key={a} className="rounded bg-gray-100 px-2 py-0.5">
                                {a} {r.areaScores[a] ?? 0}/5
                              </span>
                            ))}
                          </div>
                          {r.strengths.length > 0 && (
                            <div>
                              <div className="text-xs font-semibold text-gray-500">Working well</div>
                              <ul className="list-disc pl-5">
                                {r.strengths.map((s) => (
                                  <li key={s}>{s}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {r.fixes.length > 0 && (
                            <div>
                              <div className="text-xs font-semibold text-gray-500">Changes to make</div>
                              <ul className="space-y-1.5">
                                {r.fixes.map((f, i) => (
                                  <li key={i}>
                                    <span className="mr-2 rounded bg-gray-100 px-1.5 py-0.5 text-[11px] font-semibold">{PRIORITY_LABEL[f.priority]}</span>
                                    {f.fix}
                                    {f.why && <span className="block text-xs text-gray-500">{f.why}</span>}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </>
                      ) : (
                        <p className="text-gray-600">This article has not been reviewed yet.</p>
                      )}
                      <div className="flex flex-wrap items-start gap-2">
                        <ActionButton run={runContentReviewAction.bind(null, site.id, p.id)}>{r ? "Review again" : "Review this article"}</ActionButton>
                        {r && r.action !== "keep" && <ActionButton variant="primary" run={createReviewTicketAction.bind(null, site.id, p.id)}>Create refresh ticket</ActionButton>}
                        <a href={p.url} target="_blank" rel="noreferrer" className="self-center text-xs text-brand-700 underline">
                          Open page
                        </a>
                      </div>
                    </div>
                  </details>
                );
              })}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
