import Link from "next/link";
import { getDb } from "@/db";
import { requireSite } from "@/lib/auth";
import { PROMPT_ENGINES, isVisible, liveContentImpact, type EngineRounds, type ImpactStatus } from "@/lib/prompt-library";
import { VISIBLE_RATE, type Round } from "@/lib/prompt-rounds";
import { Badge, Card, Empty } from "@/components/ui";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmtDate } from "@/lib/date-format";

export const metadata = { title: "Article visibility" };

const STATUS: Record<ImpactStatus, { label: string; color: "green" | "amber" | "gray" }> = {
  showing: { label: "Showing up in answers", color: "green" },
  not_yet: { label: "Not showing yet", color: "amber" },
  waiting: { label: "Waiting for the next check", color: "gray" },
};

const KIND: Record<string, string> = { new_content: "New page", refresh: "Updated page" };

function Rate({ r }: { r?: Round }) {
  if (!r || !r.runs) return <span className="text-gray-300">–</span>;
  return (
    <span className="whitespace-nowrap tabular-nums">
      {Math.round(r.rate * 100)}%<span className="ml-1 text-[10px] text-gray-500">{r.visible}/{r.runs}</span>
    </span>
  );
}

function EngineRates({ rounds }: { rounds: EngineRounds }) {
  return (
    <div className="space-y-0.5">
      {PROMPT_ENGINES.map((e) => (
        <div key={e.id} className="flex justify-between gap-3 text-xs">
          <span className="text-gray-500">{e.label}</span>
          <Rate r={rounds[e.id]} />
        </div>
      ))}
    </div>
  );
}

export default async function ImpactPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const items = await liveContentImpact(db, site.id);

  const allPrompts = items.flatMap((i) => i.prompts);
  const showing = allPrompts.filter((p) => p.status === "showing").length;
  const checked = allPrompts.filter((p) => p.status !== "waiting").length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Article visibility</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Articles you published from here, and whether the AI assistants now name or cite your site for the prompts those pages answer. Each answer is checked
          several times; a prompt counts as showing up when your site is named or cited in {Math.round(VISIBLE_RATE * 100)}% of runs or more.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <div className="text-xs text-gray-500">Pages live</div>
          <div className="text-2xl font-semibold tabular-nums">{items.length}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-gray-500">Prompts those pages answer</div>
          <div className="text-2xl font-semibold tabular-nums">{allPrompts.length}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-gray-500">Showing up now</div>
          <div className="text-2xl font-semibold tabular-nums">
            {showing}
            <span className="text-base font-normal text-gray-500"> of {checked} checked</span>
          </div>
        </Card>
      </div>

      {items.length === 0 ? (
        <Card>
          <Empty>
            Nothing is live yet. When a page from the ticket board is published, it shows up here with the AI prompts it answers. Start in the{" "}
            <Link className="text-brand-700 underline" href={`/sites/${site.id}/board`}>
              ticket board
            </Link>
            .
          </Empty>
        </Card>
      ) : (
        items.map((item) => (
          <Card key={item.id} title={`#${item.number} ${item.title}`} actions={<Badge color="blue">{KIND[item.type] ?? item.type}</Badge>}>
            <div className="mb-3 flex flex-wrap items-center gap-3 text-xs text-gray-600">
              <span>Live since {fmtDate(item.liveAt)}</span>
              {item.publishedUrl && (
                <a href={item.publishedUrl} target="_blank" rel="noreferrer" className="break-all text-brand-700 underline">
                  {item.publishedUrl}
                </a>
              )}
              <Link href={`/sites/${site.id}/tickets/${item.id}`} className="text-brand-700 underline">
                Open ticket
              </Link>
            </div>
            {item.prompts.length === 0 ? (
              <p className="text-sm text-gray-500">No tracked AI prompt is linked to this page yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pb-2 pr-2">Prompt people ask</TableHead>
                      <TableHead className="pb-2 pr-2">Before the page went live</TableHead>
                      <TableHead className="pb-2 pr-2">Since it went live</TableHead>
                      <TableHead className="pb-2">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {item.prompts.map((p) => (
                      <TableRow key={p.prompt.id} className="border-t border-gray-100 align-top">
                        <TableCell className="max-w-md py-2 pr-2 whitespace-normal">
                          <div className="font-medium text-gray-900">{p.prompt.prompt}</div>
                          {p.prompt.topic && <div className="text-xs text-gray-500">{p.prompt.topic}</div>}
                        </TableCell>
                        <TableCell className="py-2 pr-2">
                          <EngineRates rounds={p.before} />
                        </TableCell>
                        <TableCell className="py-2 pr-2">
                          <EngineRates rounds={p.after} />
                        </TableCell>
                        <TableCell className="py-2">
                          <Badge color={STATUS[p.status].color}>{STATUS[p.status].label}</Badge>
                          {p.status === "showing" && (
                            <div className="mt-1 text-xs text-gray-500">
                              In {PROMPT_ENGINES.filter((e) => isVisible(p.after[e.id])).map((e) => e.label).join(" and ")}
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </Card>
        ))
      )}

      <p className="text-xs text-gray-500">
        Answers change from run to run, and AI assistants take days to pick up new pages. &quot;Waiting&quot; means the prompt has not been checked since the page went
        live.
      </p>
    </div>
  );
}
