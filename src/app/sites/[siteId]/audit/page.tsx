import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireSite } from "@/lib/auth";
import { ActionButton } from "@/components/forms";
import { Card, Empty, PageHeader } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { ISSUE_TITLE } from "@/lib/seo/page-audit";
import type { ReadinessCheck } from "@/lib/seo/agent-readiness";
import { runSiteAuditAction } from "./actions";

export const metadata = { title: "Site health" };

const SEVERITY_LABEL = { high: "Serious", medium: "Should fix", low: "Small" } as const;
const SEVERITY_CLASS = { high: "bg-red-100 text-red-800", medium: "bg-amber-100 text-amber-900", low: "bg-gray-100 text-gray-700" } as const;
const RESULT_LABEL = { pass: "Pass", warn: "Warn", fail: "Fail", skip: "Skipped" } as const;
const RESULT_CLASS = { pass: "bg-green-100 text-green-800", warn: "bg-amber-100 text-amber-900", fail: "bg-red-100 text-red-800", skip: "bg-gray-100 text-gray-500" } as const;
const RESULT_ORDER = { fail: 0, warn: 1, skip: 2, pass: 3 } as const;

function scoreClass(n: number) {
  return n >= 80 ? "text-green-700" : n >= 60 ? "text-amber-700" : "text-red-700";
}

type Readiness = { checkedAt: string; score: number; grade: string; checks: ReadinessCheck[]; categories: { key: string; label: string; score: number; grade: string; checks: number }[] };

function ReadinessSection({ report }: { report: Readiness | null }) {
  if (!report) {
    return (
      <Card title="Agent readiness">
        <p className="text-sm text-gray-600">
          Not checked yet. Click Check my pages. We read llms.txt, your pages and their markdown versions, and grade the site on seven areas that AI agents depend on.
        </p>
      </Card>
    );
  }
  const sorted = [...report.checks].sort((a, b) => RESULT_ORDER[a.result] - RESULT_ORDER[b.result]);
  return (
    <Card title={`Agent readiness · ${report.score}/100 (${report.grade})`}>
      <p className="mb-3 text-xs text-gray-500">
        Checked {new Date(report.checkedAt).toLocaleString("en-US")}. Based on the{" "}
        <a href="https://afdocs.dev/" target="_blank" rel="noreferrer" className="underline">
          Agent-Friendly Documentation Spec
        </a>
        .
      </p>
      <div className="mb-4 grid gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {report.categories.map((c) => (
          <div key={c.key} className="rounded border border-gray-200 p-2">
            <div className="text-[11px] text-gray-500">{c.label}</div>
            <div className={`text-lg font-semibold tabular-nums ${c.checks ? scoreClass(c.score) : "text-gray-400"}`}>{c.checks ? `${c.score}` : "–"}</div>
          </div>
        ))}
      </div>
      <ul className="divide-y divide-gray-100 text-sm">
        {sorted.map((c) => (
          <li key={c.id} className="flex flex-wrap items-start gap-3 py-2.5">
            <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${RESULT_CLASS[c.result]}`}>{RESULT_LABEL[c.result]}</span>
            <div className="min-w-0 flex-1">
              <div>{c.name}</div>
              <div className="text-xs text-gray-600">{c.message}</div>
              {c.result !== "pass" && c.result !== "skip" && <div className="text-xs text-gray-500">{c.fix}</div>}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default async function SiteHealthPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await requireSite(siteId);
  const db = await getDb();

  const rows = await db
    .select()
    .from(schema.pages)
    .where(and(eq(schema.pages.siteId, site.id), isNotNull(schema.pages.auditedAt)))
    .orderBy(sql`${schema.pages.seoScore} asc nulls last`, desc(schema.pages.impressions));
  const [{ total }] = await db.select({ total: sql<number>`count(*)`.mapWith(Number) }).from(schema.pages).where(eq(schema.pages.siteId, site.id));

  const avg = rows.length ? Math.round(rows.reduce((n, r) => n + (r.seoScore ?? 0), 0) / rows.length) : 0;
  const count = (sev: "high" | "medium" | "low") => rows.reduce((n, r) => n + r.seoIssues.filter((i) => i.severity === sev).length, 0);

  // The most common problems across the site, so the owner fixes the biggest group first.
  const byCode = new Map<string, { message: string; fix: string; severity: "high" | "medium" | "low"; pages: number }>();
  for (const r of rows) {
    for (const i of r.seoIssues) {
      const cur = byCode.get(i.code) ?? { message: ISSUE_TITLE[i.code] ?? i.message, fix: i.fix, severity: i.severity, pages: 0 };
      cur.pages++;
      byCode.set(i.code, cur);
    }
  }
  const common = [...byCode.values()].sort((a, b) => ({ high: 0, medium: 1, low: 2 })[a.severity] - ({ high: 0, medium: 1, low: 2 })[b.severity] || b.pages - a.pages).slice(0, 6);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Site health"
        subtitle="Two checks, read from your live site at no credit cost: on-page SEO (titles, descriptions, headings, images, links) and agent readiness (whether AI agents can read your docs, llms.txt and markdown pages)."
        actions={<ActionButton variant="primary" run={runSiteAuditAction.bind(null, site.id)}>{rows.length ? "Check more pages" : "Check my pages"}</ActionButton>}
      />

      <ReadinessSection report={(site.agentReadiness as Readiness | null) ?? null} />

      {rows.length === 0 ? (
        <Empty>No pages checked yet. Click Check my pages. We read up to 60 pages from your sitemap and score each one out of 100.</Empty>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <Card className="p-4">
              <div className="text-xs text-gray-500">On-page SEO average</div>
              <div className={`text-2xl font-semibold tabular-nums ${scoreClass(avg)}`}>{avg}/100</div>
              <div className="text-xs text-gray-500">
                {rows.length} of {total} pages checked
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-gray-500">Serious issues</div>
              <div className="text-2xl font-semibold tabular-nums">{count("high")}</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-gray-500">Should fix</div>
              <div className="text-2xl font-semibold tabular-nums">{count("medium")}</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-gray-500">Small issues</div>
              <div className="text-2xl font-semibold tabular-nums">{count("low")}</div>
            </Card>
          </div>

          {common.length > 0 && (
            <Card title="Fix these first">
              <ul className="divide-y divide-gray-100 text-sm">
                {common.map((c) => (
                  <li key={c.message} className="flex flex-wrap items-start gap-3 py-2.5">
                    <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${SEVERITY_CLASS[c.severity]}`}>{SEVERITY_LABEL[c.severity]}</span>
                    <div className="min-w-0 flex-1">
                      <div>{c.message}</div>
                      <div className="text-xs text-gray-500">{c.fix}</div>
                    </div>
                    <Badge variant="secondary">
                      {c.pages} page{c.pages === 1 ? "" : "s"}
                    </Badge>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card title="Pages, lowest score first">
            <div className="divide-y divide-gray-100">
              {rows.map((r) => (
                <details key={r.id} className="group py-2.5">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 text-sm">
                    <span className={`w-12 text-right text-base font-semibold tabular-nums ${scoreClass(r.seoScore ?? 0)}`}>{r.seoScore ?? 0}</span>
                    <span className="min-w-0 flex-1 truncate">
                      <span className="font-medium">{r.path}</span>
                      {r.title && <span className="ml-2 text-gray-500">{r.title}</span>}
                    </span>
                    <span className="text-xs text-gray-500">
                      {r.wordCount ?? 0} words · {r.seoIssues.length} issue{r.seoIssues.length === 1 ? "" : "s"}
                    </span>
                  </summary>
                  <ul className="mt-2 space-y-2 pl-[3.75rem] text-sm">
                    {r.seoIssues.length === 0 && <li className="text-green-700">No issues found.</li>}
                    {r.seoIssues.map((i) => (
                      <li key={i.code} className="flex flex-wrap items-start gap-2">
                        <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${SEVERITY_CLASS[i.severity]}`}>{SEVERITY_LABEL[i.severity]}</span>
                        <div className="min-w-0 flex-1">
                          <div>{i.message}</div>
                          <div className="text-xs text-gray-500">{i.fix}</div>
                        </div>
                      </li>
                    ))}
                    <li>
                      <a href={r.url} target="_blank" rel="noreferrer" className="text-xs text-brand-700 underline">
                        Open page
                      </a>
                    </li>
                  </ul>
                </details>
              ))}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
