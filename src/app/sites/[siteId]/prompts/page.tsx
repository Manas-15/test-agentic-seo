import { and, desc, eq, gt } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireSite } from "@/lib/auth";
import { PLAN_ENGINES, siteLimits } from "@/lib/plans";
import { summarizeRound, VISIBLE_RATE, type Round } from "@/lib/prompt-rounds";
import { daysAgo } from "@/lib/time";
import { Badge, Card, Empty } from "@/components/ui";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmtDate } from "@/lib/date-format";

export const metadata = { title: "Prompt library" };

const ENGINES = [
  { id: "chatgpt" as const, label: "ChatGPT" },
  { id: "gemini" as const, label: "Gemini" },
];
const DAYS = 90;

function Rate({ r }: { r?: Round }) {
  if (!r) return <span className="text-gray-300">–</span>;
  if (!r.runs)
    return (
      <span className="text-xs text-red-500" title={r.error ?? undefined}>
        error
      </span>
    );
  const pct = Math.round(r.rate * 100);
  const color = r.rate >= VISIBLE_RATE ? (r.cited ? "green" : "blue") : r.visible ? "amber" : "gray";
  return (
    <span className="whitespace-nowrap">
      <Badge color={color}>{pct}%</Badge>
      <span className="ml-1 text-[10px] tabular-nums text-gray-500">
        {r.visible}/{r.runs}
      </span>
    </span>
  );
}

const dayKey = (d: Date) => d.toISOString().slice(0, 10);
const dayLabel = (key: string) => fmtDate(key);

/** Prompt library: every day the prompts were checked in ChatGPT and Gemini, kept as a dated snapshot. */
export default async function PromptHub({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await requireSite(siteId);
  const db = await getDb();
  // Free accounts see ChatGPT only; Gemini is hidden for them.
  const { plan } = await siteLimits(db, site.id);
  const engines = ENGINES.filter((e) => PLAN_ENGINES[plan].includes(e.id));

  const prompts = await db.select().from(schema.aiPrompts).where(eq(schema.aiPrompts.siteId, site.id));
  const byId = new Map(prompts.map((p) => [p.id, p]));
  const checks = await db
    .select()
    .from(schema.aiPromptChecks)
    .where(and(eq(schema.aiPromptChecks.siteId, site.id), gt(schema.aiPromptChecks.createdAt, daysAgo(DAYS))))
    .orderBy(desc(schema.aiPromptChecks.createdAt));

  // One snapshot per day: a round (repeated runs of one prompt in one engine) is filed under the day it started.
  const rounds = new Map<string, typeof checks>();
  for (const c of checks) {
    const k = `${dayKey(new Date(c.createdAt))}|${c.promptId}|${c.engine}|${c.round ?? c.id}`;
    rounds.set(k, [...(rounds.get(k) ?? []), c]);
  }
  const days = new Map<string, Map<string, Partial<Record<"chatgpt" | "gemini", Round>>>>();
  for (const [k, list] of rounds) {
    const [day, promptId] = k.split("|");
    const r = summarizeRound(list);
    const perPrompt = days.get(day) ?? new Map();
    const row = perPrompt.get(promptId) ?? {};
    // A prompt checked twice in one day keeps its newest round.
    if (!row[r.engine] || r.createdAt > row[r.engine]!.createdAt) row[r.engine] = r;
    perPrompt.set(promptId, row);
    days.set(day, perPrompt);
  }
  const snapshots = [...days.entries()].sort((a, b) => b[0].localeCompare(a[0]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Prompt library</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          A dated snapshot of the questions the app asks ChatGPT and Gemini, and how often the answer names your business. Each day the prompts are checked adds a new snapshot,
          so you can see what changed over time. Showing the last {DAYS} days.
        </p>
      </div>

      {snapshots.length === 0 ? (
        <Card>
          <Empty>No snapshots yet. They appear after the first AI prompts check (Prompts &gt; In AI answers &gt; Run now).</Empty>
        </Card>
      ) : (
        <div className="space-y-3">
          {snapshots.map(([day, perPrompt], i) => {
            const rows = [...perPrompt.entries()]
              .map(([id, r]) => ({ id, prompt: byId.get(id), r }))
              .sort((a, b) => (a.prompt?.prompt ?? "").localeCompare(b.prompt?.prompt ?? ""));
            const stat = (engine: "chatgpt" | "gemini") => {
              const list = rows.map((x) => x.r[engine]).filter((r): r is Round => Boolean(r?.runs));
              const runs = list.reduce((n, r) => n + r.runs, 0);
              return { runs, named: list.reduce((n, r) => n + r.visible, 0) };
            };
            return (
              <details key={day} open={i === 0} className="rounded-xl border border-gray-200 bg-white">
                <summary className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm">
                  <span className="font-semibold text-gray-900">{dayLabel(day)}</span>
                  <span className="text-xs text-gray-500">{rows.length} prompts checked</span>
                  <span className="ml-auto flex gap-4 text-xs text-gray-600">
                    {engines.map((e) => {
                      const s = stat(e.id);
                      return (
                        <span key={e.id}>
                          {e.label}: <strong className="tabular-nums">{s.runs ? `${Math.round((s.named / s.runs) * 100)}%` : "–"}</strong> name you
                        </span>
                      );
                    })}
                  </span>
                </summary>
                <div className="overflow-x-auto border-t border-gray-100 px-4 py-3">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="pb-2">Prompt</TableHead>
                        {engines.map((e) => (
                          <TableHead key={e.id} className="pb-2">
                            {e.label}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((x) => (
                        <TableRow key={x.id}>
                          <TableCell className="max-w-xl py-1.5 pr-3 whitespace-normal">
                            {x.prompt?.prompt ?? "(deleted prompt)"}
                            {x.prompt && !x.prompt.active && <span className="ml-2 text-[10px] text-gray-400">retired</span>}
                          </TableCell>
                          {engines.map((e) => (
                            <TableCell key={e.id} className="py-1.5">
                              <Rate r={x.r[e.id]} />
                            </TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </details>
            );
          })}
        </div>
      )}
    </div>
  );
}
