import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireSite } from "@/lib/auth";
import { runJobAction } from "@/app/actions";
import { SubmitButton } from "@/components/forms";
import { PromptsSection } from "./prompts-section";
import { Badge, Card, Empty, timeAgo } from "@/components/ui";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LocalTime } from "@/components/local-time";

export default async function Insights({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Promise<{ prompts?: string }> }) {
  const { siteId } = await params;
  const { prompts: promptsParam } = await searchParams;
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const converting = await db
    .select()
    .from(schema.pages)
    .where(eq(schema.pages.siteId, site.id))
    .orderBy(desc(schema.pages.conversions), desc(schema.pages.pageviews))
    .limit(25);
  const search = await db
    .select()
    .from(schema.pages)
    .where(eq(schema.pages.siteId, site.id))
    .orderBy(desc(schema.pages.impressions))
    .limit(40);
  const pageCount = (await db.select({ id: schema.pages.id }).from(schema.pages).where(eq(schema.pages.siteId, site.id))).length;
  const reports = await db
    .select()
    .from(schema.reports)
    .where(eq(schema.reports.siteId, site.id))
    .orderBy(desc(schema.reports.createdAt))
    .limit(15);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">In AI answers</h1>
          <p className="mt-1 whitespace-nowrap text-sm text-muted-foreground">What ChatGPT and Gemini say when buyers ask about your business, and which of your pages to improve.</p>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {pageCount} pages in the inventory. Pages that bring conversions steer keyword research and audits.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <form action={runJobAction.bind(null, site.id, "inventory")}>
            <SubmitButton variant="secondary">Sync sitemap + Search Console</SubmitButton>
          </form>
          <form action={runJobAction.bind(null, site.id, "conversions")}>
            <SubmitButton variant="secondary">Sync conversions</SubmitButton>
          </form>
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-5 text-sm">
        <div className="font-semibold text-gray-900">What this page is</div>
        <p className="mt-1 text-gray-700">
          Buyers ask ChatGPT and Gemini questions like &ldquo;what is the best tool for my business?&rdquo; This page checks whether their answers name your business,
          and shows which questions you lose.
        </p>
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-gray-700">
          <li>Look at the percentage. It shows how often the AI names you.</li>
          <li>Find a question where you are not named. That is a gap.</li>
          <li>Follow the next step to write an article for it.</li>
        </ol>
      </div>

      <PromptsSection db={db} site={site} showAll={promptsParam === "all"} />

      <details className="rounded-xl border border-gray-200 bg-white p-5">
        <summary className="cursor-pointer text-sm font-semibold text-gray-900">Other data: conversions, Google results and reports</summary>
        <div className="mt-6 space-y-6">

      <Card title="Pages that bring conversions (analytics, 30 days)">
        {converting.every((p) => p.conversions === 0) ? (
          <Empty>No conversion data yet. Connect Google Analytics 4 or PostHog in Settings &gt; Analytics, then sync.</Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pb-2">Page</TableHead>
                <TableHead className="pb-2">Type</TableHead>
                <TableHead className="pb-2 text-right">Visits</TableHead>
                <TableHead className="pb-2 text-right">Converting sessions</TableHead>
                <TableHead className="pb-2 text-right">Rate</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {converting
                .filter((p) => p.conversions > 0)
                .map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="py-1.5 pr-2">
                      <a href={p.url} target="_blank" rel="noreferrer" className="hover:underline">
                        {p.path}
                      </a>
                    </TableCell>
                    <TableCell className="py-1.5">
                      <Badge>{p.pageType}</Badge>
                    </TableCell>
                    <TableCell className="py-1.5 text-right">{p.pageviews}</TableCell>
                    <TableCell className="py-1.5 text-right font-medium">{p.conversions}</TableCell>
                    <TableCell className="py-1.5 text-right text-gray-600">{p.pageviews ? `${((p.conversions / p.pageviews) * 100).toFixed(1)}%` : "-"}</TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Card title="Search performance by page (Search Console, 28 days)">
        {search.every((p) => p.impressions === 0) ? (
          <Empty>No Search Console data yet. Connect it in Settings &gt; Search Console and sync.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pb-2">Page</TableHead>
                  <TableHead className="pb-2 text-right">Clicks</TableHead>
                  <TableHead className="pb-2 text-right">Impressions</TableHead>
                  <TableHead className="pb-2 text-right">CTR</TableHead>
                  <TableHead className="pb-2 text-right">Position</TableHead>
                  <TableHead className="pb-2 text-right">Conv.</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {search.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="max-w-xs truncate py-1.5 pr-2">{p.path}</TableCell>
                    <TableCell className="py-1.5 text-right">{p.clicks}</TableCell>
                    <TableCell className="py-1.5 text-right">{p.impressions}</TableCell>
                    <TableCell className="py-1.5 text-right">{(p.ctr * 100).toFixed(1)}%</TableCell>
                    <TableCell className={`py-1.5 text-right ${p.position && p.position > 10 && p.position <= 30 ? "font-medium text-amber-700" : ""}`}>
                      {p.position?.toFixed(1) ?? "-"}
                    </TableCell>
                    <TableCell className="py-1.5 text-right">{p.conversions || ""}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      <Card title="Agent reports">
        {reports.length === 0 ? (
          <Empty>No reports yet.</Empty>
        ) : (
          <div className="space-y-5">
            {reports.map((r) => (
              <div key={r.id} className="border-b border-gray-100 pb-4 last:border-0">
                <div className="mb-1 flex items-center gap-2 text-xs text-gray-500">
                  <Badge color={r.kind === "research" ? "blue" : r.kind === "audit" ? "amber" : r.kind === "prompts" ? "purple" : "green"}>{r.kind === "prompts" ? "AI prompts" : r.kind}</Badge>
                  <LocalTime iso={new Date(r.createdAt).toISOString()} mode="datetime" /> ({timeAgo(r.createdAt)})
                </div>
                <ul className="list-disc space-y-0.5 pl-5 text-sm text-gray-700">
                  {r.summary
                    .split("\n")
                    .filter(Boolean)
                    .map((l, i) => (
                      <li key={i}>{l.replace(/^[-*]\s*/, "")}</li>
                    ))}
                </ul>
                {Array.isArray((r.data as { doNotPursue?: unknown[] }).doNotPursue) && ((r.data as { doNotPursue: unknown[] }).doNotPursue.length > 0) && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs text-brand-700">Rejected keywords</summary>
                    <ul className="mt-1 list-disc pl-5 text-xs text-gray-600">
                      {(r.data as { doNotPursue: { keyword: string; reason: string }[] }).doNotPursue.map((d, i) => (
                        <li key={i}>
                          <strong>{d.keyword}</strong>: {d.reason}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                {Array.isArray((r.data as { dataGaps?: unknown[] }).dataGaps) && (r.data as { dataGaps: string[] }).dataGaps.length > 0 && (
                  <p className="mt-2 text-xs text-gray-500">Data gaps: {(r.data as { dataGaps: string[] }).dataGaps.join("; ")}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
        </div>
      </details>
    </div>
  );
}
