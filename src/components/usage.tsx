import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { UsageEvent } from "@/db/schema";
import type { UsageTotals } from "@/lib/usage-queries";
import { fmtTokens, KIND_LABEL, TASK_LABEL } from "@/lib/usage";
import { Empty } from "./ui";

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-md bg-gray-50 px-3 py-2">
      <div className="text-lg font-semibold tabular-nums">{value}</div>
      <div className="text-xs text-gray-600">{label}</div>
      {hint && <div className="text-[11px] text-gray-400">{hint}</div>}
    </div>
  );
}

/** Token and call totals: AI in/out tokens, by model, by job type, and external calls. */
export function UsageSummary({ t, compact }: { t: UsageTotals; compact?: boolean }) {
  if (t.ai.calls === 0 && t.external.length === 0) return <Empty>No AI calls or searches recorded yet.</Empty>;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Input tokens" value={fmtTokens(t.ai.input)} hint={t.ai.cacheRead ? `${fmtTokens(t.ai.cacheRead)} more read from cache` : undefined} />
        <Stat label="Output tokens" value={fmtTokens(t.ai.output)} hint="Includes the model's thinking" />
        <Stat label="AI calls" value={String(t.ai.calls)} />
        <Stat label="Searches and lookups" value={String(t.external.reduce((n, e) => n + e.units, 0))} />
      </div>
      {!compact && (
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <div className="mb-1 text-xs font-semibold text-gray-700">By job type</div>
            <Table>
              <TableBody>
                {t.byTask.map((r) => (
                  <TableRow key={r.task} className="border-t border-gray-100">
                    <TableCell className="py-1">{TASK_LABEL[r.task] ?? r.task}</TableCell>
                    <TableCell className="py-1 text-right tabular-nums text-gray-600">{fmtTokens(r.input)} in</TableCell>
                    <TableCell className="py-1 text-right tabular-nums">{fmtTokens(r.output)} out</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div>
            <div className="mb-1 text-xs font-semibold text-gray-700">By model</div>
            <Table>
              <TableBody>
                {t.byModel.map((r) => (
                  <TableRow key={`${r.provider}/${r.model}`} className="border-t border-gray-100">
                    <TableCell className="py-1 font-mono">{r.model}</TableCell>
                    <TableCell className="py-1 text-right tabular-nums text-gray-600">{fmtTokens(r.input)} in</TableCell>
                    <TableCell className="py-1 text-right tabular-nums">{fmtTokens(r.output)} out</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div>
            <div className="mb-1 text-xs font-semibold text-gray-700">Searches, lookups and screenshots</div>
            {t.external.length === 0 ? (
              <p className="text-xs text-gray-500">None.</p>
            ) : (
              <Table>
                <TableBody>
                  {t.external.map((r) => (
                    <TableRow key={`${r.kind}/${r.provider}`} className="border-t border-gray-100">
                      <TableCell className="py-1">{KIND_LABEL[r.kind] ?? r.kind}</TableCell>
                      <TableCell className="py-1 text-gray-600">{r.provider.replace(/_/g, " ")}</TableCell>
                      <TableCell className="py-1 text-right tabular-nums">{r.units}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Every call of one job, in order. */
export function UsageEventsTable({ events }: { events: UsageEvent[] }) {
  if (!events.length) return null;
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pb-1">Time</TableHead>
            <TableHead className="pb-1">What</TableHead>
            <TableHead className="pb-1">Model / service</TableHead>
            <TableHead className="pb-1 text-right">In</TableHead>
            <TableHead className="pb-1 text-right">Out</TableHead>
            <TableHead className="pb-1 text-right">Cached</TableHead>
            <TableHead className="pb-1 text-right">Count</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {events.map((e) => (
            <TableRow key={e.id} className="border-t border-gray-100">
              <TableCell className="py-1 pr-2 tabular-nums text-gray-500">{new Date(e.createdAt).toLocaleTimeString()}</TableCell>
              <TableCell className="py-1 pr-2">
                {e.kind === "ai" ? TASK_LABEL[e.task] ?? e.task : KIND_LABEL[e.kind] ?? e.kind}
                {e.kind !== "ai" && e.detail && <span className="ml-1 text-gray-400">{e.detail.slice(0, 60)}</span>}
              </TableCell>
              <TableCell className="py-1 pr-2 font-mono">{e.kind === "ai" ? e.model : e.provider.replace(/_/g, " ")}</TableCell>
              <TableCell className="py-1 text-right tabular-nums">{e.kind === "ai" ? fmtTokens(e.inputTokens) : ""}</TableCell>
              <TableCell className="py-1 text-right tabular-nums">{e.kind === "ai" ? fmtTokens(e.outputTokens) : ""}</TableCell>
              <TableCell className="py-1 text-right tabular-nums text-gray-500">{e.cacheReadTokens ? fmtTokens(e.cacheReadTokens) : ""}</TableCell>
              <TableCell className="py-1 text-right tabular-nums">{e.kind === "ai" ? "" : e.units}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
