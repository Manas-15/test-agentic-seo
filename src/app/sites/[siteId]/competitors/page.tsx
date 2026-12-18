import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireSite } from "@/lib/auth";
import { ActionButton } from "@/components/forms";
import { decryptSecrets } from "@/lib/crypto";
import { parseCompetitors } from "@/lib/integrations/ai-assistants";
import { withDefaults } from "@/lib/site-config";
import { createGapTicketAction, runCompetitorAnalysisAction } from "../keywords/actions";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, Empty, timeAgo } from "@/components/ui";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Competitors" };

/** Competitors: the keyword gaps between your site and the competitors you added in Settings. */
export default async function Competitors({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await requireSite(siteId);
  const db = await getDb();

  const gaps = await db
    .select()
    .from(schema.competitorKeywords)
    .where(eq(schema.competitorKeywords.siteId, site.id))
    .orderBy(desc(schema.competitorKeywords.opportunity))
    .limit(60);
  const hasDataForSeo = Boolean(decryptSecrets(site.secrets).dataforseoLogin);
  const listed = parseCompetitors(withDefaults(site.config).business.competitors);
  const rivals = listed.filter((c) => c.domain);
  // Share of AI answers that name you or each competitor, on the assistant where you do worst.
  const checks = (await db.select().from(schema.aiPromptChecks).where(eq(schema.aiPromptChecks.siteId, site.id))).filter((c) => !c.error);
  const ENGINE_NAME: Record<"chatgpt" | "gemini", string> = { chatgpt: "ChatGPT", gemini: "Gemini" };
  const engines = (["chatgpt", "gemini"] as const)
    .map((e) => {
      const runs = checks.filter((c) => c.engine === e);
      const you = runs.filter((c) => c.mentioned || c.cited).length;
      return { engine: e, runs, you };
    })
    .filter((x) => x.runs.length > 0)
    .sort((a, b) => a.you / a.runs.length - b.you / b.runs.length);
  const weakest = engines[0];
  const pctOf = (n: number, d: number) => Math.round((n / d) * 100);
  const share = {
    subtitle: weakest ? `On ${ENGINE_NAME[weakest.engine]}, your weakest assistant` : "No AI answers checked yet",
    rows: [
      { name: new URL(site.siteUrl).hostname.replace(/^www\./, ""), you: true, pct: weakest ? pctOf(weakest.you, weakest.runs.length) : 0 },
      ...listed
        .filter((c) => c.name)
        .map((c) => ({
          name: c.name,
          you: false,
          pct: weakest
            ? pctOf(
                weakest.runs.filter((r) => r.competitors.some((n) => n.toLowerCase() === c.name.toLowerCase())).length,
                weakest.runs.length,
              )
            : 0,
        })),
    ].sort((a, b) => b.pct - a.pct),
  };
  const gapAt = gaps.reduce<Date | null>((m, g) => (!m || g.updatedAt > m ? g.updatedAt : m), null);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Competitors</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">See which keywords your competitors win that you do not.</p>
      </div>

      <Card title="You and your competitors" actions={<span className="text-xs text-gray-500">{share.subtitle}</span>}>
          <ul className="divide-y">
            {share.rows.map((r) => (
              <li key={r.name} className="flex items-center gap-4 py-2.5 text-sm">
                <span className={`w-40 shrink-0 truncate ${r.you ? "font-semibold text-brand-800" : "font-medium text-gray-900"}`}>{r.name}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
                  <div className={`h-full rounded-full ${r.you ? "bg-brand-600" : "bg-gray-400"}`} style={{ width: `${r.pct}%` }} />
                </div>
                <span className="w-12 shrink-0 text-right tabular-nums text-gray-700">{r.pct}%</span>
              </li>
            ))}
          </ul>
      </Card>

      <Card
        title="Competitor keyword gaps"
        actions={
          <ActionButton variant="secondary" run={runCompetitorAnalysisAction.bind(null, site.id)}>
            {gaps.length ? "Analyze again" : "Analyze competitors"}
          </ActionButton>
        }
      >
        <p className="mb-3 max-w-3xl text-xs text-gray-600">
          Keywords your competitors rank for in the top 20 on Google that you do not, or rank much lower for. {gapAt ? `Last analyzed ${timeAgo(gapAt)}. ` : ""}
          This part is optional and needs your own DataForSEO account. It uses no credits, but it makes paid requests on that account (about {Math.min(rivals.length, 5) + 1} {Math.min(rivals.length, 5) + 1 === 1 ? "request" : "requests"} per run).
        </p>
        {!hasDataForSeo ? (
          <Empty>
            Competitor analysis is optional. It needs your own DataForSEO account: add your login in{" "}
            <Link className="font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800" href={`/sites/${site.id}/settings/services`}>
              Settings &gt; Data services
            </Link>
            . The rest of the app works without it.
          </Empty>
        ) : rivals.length === 0 ? (
          <Empty>Add your competitors and their websites in Settings &gt; Business (one per line, like &quot;Name - https://example.com&quot;), then analyze.</Empty>
        ) : gaps.length === 0 ? (
          <Empty>Not analyzed yet. Click Analyze competitors to see what {rivals.map((r) => r.name).slice(0, 3).join(", ")} rank for.</Empty>
        ) : (
          <div className="-m-4 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-full px-4 py-3">Keyword</TableHead>
                  <TableHead className="px-4 py-3">Searches / month</TableHead>
                  <TableHead className="px-4 py-3">Difficulty</TableHead>
                  <TableHead className="px-4 py-3">Gap</TableHead>
                  <TableHead className="px-4 py-3">Your rank</TableHead>
                  <TableHead className="px-4 py-3">Who ranks</TableHead>
                  <TableHead className="px-4 py-3">Article</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {gaps.map((g) => (
                  <TableRow key={g.id} className="align-top">
                    <TableCell className="px-4 py-3 whitespace-normal">
                      <div className="font-medium text-gray-900">{g.keyword}</div>
                      {g.intent && <div className="text-xs text-gray-500">{g.intent}</div>}
                    </TableCell>
                    <TableCell className="px-4 py-3 tabular-nums">{g.volume ?? "-"}</TableCell>
                    <TableCell className="px-4 py-3 tabular-nums">{g.difficulty ?? "-"}</TableCell>
                    <TableCell className="px-4 py-3 whitespace-nowrap">
                      <Badge className={g.kind === "missing" ? "bg-red-50 text-red-700" : g.kind === "weak" ? "bg-amber-50 text-amber-700" : "bg-gray-100 text-gray-700"}>
                        {g.kind === "missing" ? "You have no page" : g.kind === "weak" ? "You rank low" : "They rank higher"}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-4 py-3 tabular-nums">{g.ourPosition ?? "-"}</TableCell>
                    <TableCell className="px-4 py-3 text-xs whitespace-normal text-gray-600">
                      {g.competitors.slice(0, 3).map((c) => (
                        <div key={c.domain}>
                          {c.domain} <span className="tabular-nums text-gray-400">#{c.position}</span>
                        </div>
                      ))}
                    </TableCell>
                    <TableCell className="px-4 py-3 whitespace-nowrap">
                      {g.ticketId ? (
                        <a className="text-xs font-medium text-brand-700 hover:underline" href={`/sites/${site.id}/tickets/${g.ticketId}`}>
                          Ticket created
                        </a>
                      ) : (
                        <ActionButton run={createGapTicketAction.bind(null, site.id, g.id)}>Create ticket</ActionButton>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

    </div>
  );
}
