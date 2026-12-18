import { Trash2 } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import Link from "next/link";
import { and, desc, eq, gt, inArray } from "drizzle-orm";
import type { Db } from "@/db";
import { schema } from "@/db";
import type { Site } from "@/db/schema";
import { latestRounds, VISIBLE_RATE, type Round } from "@/lib/prompt-rounds";
import { addPromptAction, checkPromptNowAction, promptTicketAction, retirePromptAction, runJobAction } from "@/app/actions";
import { parseCompetitors } from "@/lib/integrations/ai-assistants";
import { PLAN_ENGINES, siteLimits } from "@/lib/plans";
import { loadPlatformAi } from "@/lib/platform-ai";
import { CREDIT_COST } from "@/lib/credits";
import { daysAgo } from "@/lib/time";
import { withDefaults } from "@/lib/site-config";
import { ActionButton, ActionForm, SubmitButton, TestButton } from "@/components/forms";
import { Badge, Card, Empty, Field, Input, timeAgo } from "@/components/ui";
import { fmtDate } from "@/lib/date-format";

const ENGINES = [
  { id: "chatgpt" as const, label: "ChatGPT" },
  { id: "gemini" as const, label: "Gemini" },
];

// Phase 1: tickets are only created or updated for blog articles and alternatives pages.
function isTicketablePath(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const path = new URL(url).pathname;
    return path.startsWith("/blog/") || path.startsWith("/alternatives/");
  } catch {
    return false;
  }
}

function Cell({ r }: { r?: Round }) {
  if (!r) return <span className="text-gray-300">–</span>;
  if (!r.runs) {
    // An out-of-credits or billing error from the AI provider is fixed by adding credits, so say that in the cell.
    const billing = /credits|quota|billing/i.test(r.error ?? "");
    return (
      <span title={r.error ?? ""} className="text-xs text-red-500">
        {billing ? "no credits" : "error"}
      </span>
    );
  }
  const s = r.sample!;
  const names = Object.entries(r.competitors)
    .sort((a, b) => b[1] - a[1])
    .map(([n, k]) => `${n} ${k}/${r.runs}`)
    .join(", ");
  const tip = `${s.model} · ${fmtDate(r.createdAt)} · named or cited in ${r.visible} of ${r.runs} runs, cited in ${r.cited}${r.errors ? `, ${r.errors} failed` : ""}${names ? `\nCompetitors: ${names}` : ""}\n\nLatest answer:\n${s.answerExcerpt.slice(0, 400)}`;
  const pct = Math.round(r.rate * 100);
  const color = r.rate >= VISIBLE_RATE ? (r.cited ? "green" : "blue") : r.visible ? "amber" : "gray";
  return (
    <span title={tip} className="whitespace-nowrap">
      <Badge color={color}>{pct}%</Badge>
      <span className="ml-1 text-[10px] tabular-nums text-gray-500">
        {r.visible}/{r.runs}
        {r.cited ? ` · ${r.cited} cited` : ""}
      </span>
    </span>
  );
}

/** Insights: prompts people use in ChatGPT and Gemini, demand, visibility, competitor share and content mapping. */
export async function PromptsSection({ db, site, showAll }: { db: Db; site: Site; showAll: boolean }) {
  const config = withDefaults(site.config);
  const { plan, limits } = await siteLimits(db, site.id);
  // Free accounts see ChatGPT only; Gemini is hidden for them.
  const engines = ENGINES.filter((e) => PLAN_ENGINES[plan].includes(e.id));
  // The platform's AI keys decide which engines can run. An engine without a key shows "no AI key", not an error.
  const ai = await loadPlatformAi(db);
  const hasKey: Record<"chatgpt" | "gemini", boolean> = {
    chatgpt: Boolean(ai?.keys.openaiKey || (ai?.llm.provider === "openai" && ai.keys.llmApiKey)),
    gemini: Boolean(ai?.keys.geminiKey || (ai?.llm.provider === "gemini" && ai.keys.llmApiKey)),
  };
  // Credits, not locks, decide which prompts get checked. Nothing is locked.
  const locked = new Set<string>();
  const prompts = await db
    .select()
    .from(schema.aiPrompts)
    .where(and(eq(schema.aiPrompts.siteId, site.id), eq(schema.aiPrompts.active, true)));
  prompts.sort((a, b) => (b.demand ?? -1) - (a.demand ?? -1) || a.prompt.localeCompare(b.prompt));

  const checks = prompts.length
    ? await db
        .select()
        .from(schema.aiPromptChecks)
        .where(and(inArray(schema.aiPromptChecks.promptId, prompts.map((p) => p.id)), gt(schema.aiPromptChecks.createdAt, daysAgo(60))))
        .orderBy(desc(schema.aiPromptChecks.createdAt))
    : [];
  // Latest round (repeated runs) per prompt and engine.
  const latest = latestRounds(checks);
  const latestList = [...latest.values()].filter((r) => r.runs > 0);
  const totalRuns = latestList.reduce((n, r) => n + r.runs, 0);

  const ticketIds = prompts.flatMap((p) => [p.gapTicketId, p.mappedTicketId]).filter((x): x is string => Boolean(x));
  const tickets = ticketIds.length
    ? await db.select({ id: schema.tickets.id, number: schema.tickets.number, status: schema.tickets.status }).from(schema.tickets).where(inArray(schema.tickets.id, ticketIds))
    : [];
  const ticketById = new Map(tickets.map((t) => [t.id, t]));

  // Mention rate per engine (share of all runs that name or cite you) and competitor rates over the latest rounds.
  const engineStats = engines.map((e) => {
    const list = latestList.filter((r) => r.engine === e.id);
    const runs = list.reduce((n, r) => n + r.runs, 0);
    return {
      ...e,
      prompts: list.length,
      runs,
      named: list.reduce((n, r) => n + r.visible, 0),
      cited: list.reduce((n, r) => n + r.cited, 0),
      visiblePrompts: list.filter((r) => r.rate >= VISIBLE_RATE).length,
    };
  });
  const brands = [{ name: site.name, you: true }, ...parseCompetitors(config.business.competitors).map((c) => ({ name: c.name, you: false }))];
  const share = brands
    .map((b) => ({
      ...b,
      count: latestList.reduce((n, r) => n + (b.you ? r.visible : (r.competitors[b.name] ?? 0)), 0),
    }))
    .sort((a, b) => b.count - a.count);
  const ownDomain = new URL(site.siteUrl).hostname.replace(/^www\./, "");
  const domainCounts = new Map<string, number>();
  for (const r of latestList) for (const [d, n] of Object.entries(r.citedDomains)) if (d !== ownDomain) domainCounts.set(d, (domainCounts.get(d) ?? 0) + n);
  const topDomains = [...domainCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);

  const shown = showAll ? prompts : prompts.slice(0, 20);
  // The next step for a beginner: the most valuable prompt where AI does not name the business yet.
  const namedIn = (pid: string) => engines.some((e) => {
    const r = latest.get(`${pid}:${e.id}`);
    return Boolean(r && r.runs > 0 && r.rate >= VISIBLE_RATE);
  });
  const nextGap = prompts.find((p) => !locked.has(p.id) && !namedIn(p.id) && !p.gapTicketId && p.action !== "covered") ?? null;
  const counts = { covered: prompts.filter((p) => p.action === "covered").length, update: prompts.filter((p) => p.action === "update").length, new: prompts.filter((p) => p.action === "new").length };

  return (
    <Card
      title="AI assistant prompts (ChatGPT and Gemini)"
      actions={
        <div className="flex items-center gap-3">
          <span className="text-xs text-gray-500">Last run {timeAgo(site.lastPromptsAt)}</span>
          <form action={runJobAction.bind(null, site.id, "prompts")}>
            <SubmitButton size="sm" variant="secondary">
              Run now
            </SubmitButton>
          </form>
        </div>
      }
    >
      {prompts.length === 0 ? (
        <Empty>
          No prompts yet. Click Run now, or wait for the weekly run after keyword research. Set the engines in{" "}
          <Link className="underline" href={`/sites/${site.id}/settings/ai-prompts`}>
            Settings &gt; AI prompts
          </Link>
          .
        </Empty>
      ) : (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-4">
            {engineStats.map((e) => (
              <div key={e.id} className="rounded-md bg-gray-50 px-3 py-2">
                <div className="text-lg font-semibold tabular-nums">{e.runs ? `${Math.round((e.named / e.runs) * 100)}%` : "–"}</div>
                <div className="text-xs text-gray-600">
                  of {e.label} runs name you
                  {e.runs
                    ? ` (${e.named} of ${e.runs} runs, ${e.cited} cite a page; visible for ${e.visiblePrompts} of ${e.prompts} prompts)`
                    : " (not checked)"}
                </div>
              </div>
            ))}
            <div className="rounded-md bg-gray-50 px-3 py-2 sm:col-span-2">
              <div className="text-xs text-gray-600">Content for these prompts</div>
              <div className="mt-1 flex gap-2 text-sm">
                <Badge color="green">{counts.covered} covered</Badge>
                <Badge color="amber">{counts.update} need an update</Badge>
                <Badge color="red">{counts.new} need new content</Badge>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-brand-200 bg-brand-50 p-4 text-sm">
            <div className="font-semibold text-brand-900">Next step</div>
            {nextGap ? (
              <div className="mt-1 flex flex-wrap items-center justify-between gap-3 text-brand-900">
                <span>
                  AI does not name your business for <strong>&ldquo;{nextGap.prompt}&rdquo;</strong> yet. Write an article that answers it, and the app will check it again next week.
                </span>
                <ActionButton variant="primary" run={promptTicketAction.bind(null, site.id, nextGap.id)}>Write an article for this</ActionButton>
              </div>
            ) : (
              <p className="mt-1 text-brand-900">Nothing to do right now. Every tracked question names your business, or is already being written.</p>
            )}
          </div>
          {(() => {
            // Every prompt where AI does not name the business on any engine, with who it named instead and the answer.
            const gaps = prompts
              .map((p) => ({
                prompt: p,
                rounds: engines.map((e) => latest.get(`${p.id}:${e.id}`)).filter((r): r is Round => Boolean(r && r.runs > 0 && r.rate < VISIBLE_RATE)),
              }))
              .filter((g) => g.rounds.length > 0);
            if (gaps.length === 0) return null;
            return (
              <div className="rounded-lg border border-gray-200 p-4">
                <div className="text-sm font-semibold text-gray-900">Prompts where AI does not name your business ({gaps.length})</div>
                <p className="mt-0.5 text-xs text-gray-500">For each prompt: the competitors the AI named instead, and its latest answer. Open a row to read the answer.</p>
                <ul className="mt-3 divide-y divide-gray-100">
                  {gaps.slice(0, showAll ? undefined : 10).map((g) => (
                    <li key={g.prompt.id} className="py-3">
                      <div className="text-sm text-gray-900">&ldquo;{g.prompt.prompt}&rdquo;</div>
                      {g.rounds.map((r) => {
                        const names = Object.entries(r.competitors).sort((a, b) => b[1] - a[1]);
                        const label = engines.find((e) => e.id === r.engine)?.label ?? r.engine;
                        return (
                          <details key={`${g.prompt.id}:${r.engine}`} className="mt-2 text-xs">
                            <summary className="cursor-pointer text-gray-700">
                              {label}:{" "}
                              {names.length ? (
                                names.map(([n, k], i) => (
                                  <span key={n}>
                                    {i > 0 && ", "}
                                    <span className="font-medium">{n}</span> <span className="text-gray-500">({k}/{r.runs})</span>
                                  </span>
                                ))
                              ) : (
                                <span className="text-gray-500">no competitor named</span>
                              )}
                            </summary>
                            <div className="mt-2 whitespace-pre-wrap rounded bg-gray-50 p-3 text-gray-700">
                              {r.sample?.answerExcerpt ?? "No answer saved yet."}
                            </div>
                          </details>
                        );
                      })}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })()}
          {latestList.length > 0 && (
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <div className="mb-1 text-xs font-semibold text-gray-700">% of AI answers that name each brand ({totalRuns} answers)</div>
                <ul className="space-y-1">
                  {share.map((s) => (
                    <li key={s.name} className="text-xs">
                      <div className="flex justify-between">
                        <span className={s.you ? "font-semibold text-brand-700" : ""}>
                          {s.name}
                          {s.you ? " (you)" : ""}
                        </span>
                        <span className="tabular-nums text-gray-600">
                          {s.count} answers · {totalRuns ? Math.round((s.count / totalRuns) * 100) : 0}%
                        </span>
                      </div>
                      <div className="mt-0.5 h-1.5 rounded bg-gray-100">
                        <div className={`h-1.5 rounded ${s.you ? "bg-brand-500" : "bg-gray-400"}`} style={{ width: `${totalRuns ? (s.count / totalRuns) * 100 : 0}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
                {share.length === 1 && <p className="mt-1 text-xs text-gray-500">Add competitors in Settings &gt; Business profile to compare.</p>}
              </div>
              <div>
                <div className="mb-1 text-xs font-semibold text-gray-700">Other sites the AI cites most</div>
                {topDomains.length === 0 ? (
                  <p className="text-xs text-gray-500">None yet.</p>
                ) : (
                  <ul className="space-y-0.5 text-xs">
                    {topDomains.map(([d, n]) => (
                      <li key={d} className="flex justify-between">
                        <span>{d}</span>
                        <span className="tabular-nums text-gray-600">{n}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          <details className="mb-4 rounded-md border border-gray-200 bg-white p-4">
            <summary className="cursor-pointer text-sm font-medium text-brand-700">+ Add a prompt</summary>
            <div className="mt-3 max-w-2xl">
              <ActionForm action={addPromptAction.bind(null, site.id)} submitLabel="Add prompt">
                <Field label="Prompt (as people type it into ChatGPT or Gemini)">
                  <Input name="prompt" placeholder="What is the best payroll software for a 20-person company in India?" />
                </Field>
                <Field label="Matching search keyword (optional, for the demand estimate)">
                  <Input name="keyword" placeholder="payroll software for small business india" />
                </Field>
              </ActionForm>
            </div>
          </details>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pb-2 pr-2">Prompt</TableHead>
                  <TableHead className="pb-2 pr-2 text-right">Demand</TableHead>
                  {engines.map((e) => (
                    <TableHead key={e.id} className="pb-2 pr-2">
                      {e.label}
                    </TableHead>
                  ))}
                  <TableHead className="pb-2 pr-2">Your content</TableHead>
                  <TableHead className="pb-2" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((p) => {
                  const gap = p.gapTicketId ? ticketById.get(p.gapTicketId) : undefined;
                  const mappedTicket = p.mappedTicketId ? ticketById.get(p.mappedTicketId) : undefined;
                  return (
                    <TableRow key={p.id} className="border-t border-gray-100 align-top">
                      <TableCell className="max-w-md py-2 pr-2">
                        <div className="font-medium text-gray-900">{p.prompt}</div>
                        <div className="text-xs text-gray-500">
                          {[p.topic, p.stage, p.keyword && `keyword: ${p.keyword}`, p.source === "manual" && "added by team"].filter(Boolean).join(" · ")}
                        </div>
                      </TableCell>
                      <TableCell className="py-2 pr-2 text-right tabular-nums" title={p.demandSource || "No demand data for this keyword"}>
                        {p.demand != null ? p.demand.toLocaleString() : <span className="text-gray-300">–</span>}
                        {p.demandSource && <div className="text-[10px] text-gray-400">{p.demandSource.startsWith("Google") ? "Google/mo" : "GSC impr."}</div>}
                      </TableCell>
                      {engines.map((e) => (
                        <TableCell key={e.id} className="py-2 pr-2">
                          {locked.has(p.id) ? <span className="text-xs text-gray-400">locked</span> : !hasKey[e.id] ? <span className="text-xs text-gray-400">no AI key</span> : <Cell r={latest.get(`${p.id}:${e.id}`)} />}
                        </TableCell>
                      ))}
                      <TableCell className="w-[28rem] max-w-[28rem] py-2 pr-4 text-xs">
                        {p.action && (
                          <Badge color={p.action === "covered" ? "green" : p.action === "update" ? "amber" : "red"}>
                            {p.action === "covered" ? "covered" : p.action === "update" ? "update" : "new"} {p.matchScore != null ? `· ${p.matchScore}` : ""}
                          </Badge>
                        )}
                        {p.mappedUrl && (
                          <a href={p.mappedUrl} target="_blank" rel="noreferrer" className="ml-1 break-all text-brand-700 underline">
                            {new URL(p.mappedUrl).pathname}
                          </a>
                        )}
                        {mappedTicket && (
                          <Link href={`/sites/${site.id}/tickets/${mappedTicket.id}`} className="ml-1 text-brand-700 underline">
                            #{mappedTicket.number}
                          </Link>
                        )}
                        {p.matchReason && <div className="mt-0.5 text-gray-500">{p.matchReason}</div>}
                      </TableCell>
                      <TableCell className="py-2 pl-2 align-middle">
                        <div className="grid grid-cols-[5.5rem_6.5rem_1.25rem] items-center gap-3">
                          {locked.has(p.id) ? (
                            <Link href="/account/plan" className="col-span-3 text-xs text-brand-700 underline">
                              Unlock on your plan
                            </Link>
                          ) : (
                            <>
                              <div>
                                <TestButton run={checkPromptNowAction.bind(null, site.id, p.id)} label="Check now" />
                              </div>
                              <div className="min-w-0">
                                {gap ? (
                                  <Link href={`/sites/${site.id}/tickets/${gap.id}`} className="block text-xs text-brand-700 underline">
                                    Ticket #{gap.number}
                                  </Link>
                                ) : (
                                  p.action !== "covered" && isTicketablePath(p.mappedUrl) && (
                                    <ActionButton run={promptTicketAction.bind(null, site.id, p.id)}>{p.action === "update" ? "Update ticket" : "Create ticket"}</ActionButton>
                                  )
                                )}
                              </div>
                              <div>
                                <ActionButton variant="ghost" run={retirePromptAction.bind(null, site.id, p.id)} confirm="Stop tracking this prompt?">
                                  <Trash2 className="h-4 w-4 text-red-600" aria-hidden />
                                  <span className="sr-only">Remove prompt</span>
                                </ActionButton>
                              </div>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          {plan !== "internal" && (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Each prompt check costs {CREDIT_COST.promptCheck} credit, with up to {limits.runsPerPrompt} runs in each assistant.{" "}
              <Link href="/account/plan" className="underline">
                See Plan and usage
              </Link>
              .
            </p>
          )}
          {prompts.length > 20 && (
            <Link href={showAll ? "?" : "?prompts=all"} className="text-sm text-brand-700 underline">
              {showAll ? "Show the top 20" : `Show all ${prompts.length} prompts`}
            </Link>
          )}
          <p className="text-xs text-gray-500">
            Demand is an estimate: Google monthly searches (DataForSEO) or Search Console impressions for the prompt&apos;s keyword. AI assistants do not publish prompt
            volumes. AI answers change on almost every run, so each prompt is asked {config.aiVisibility.runsPerPrompt} times per assistant. The % is the share of
            runs that name you or link to your site; {Math.round(VISIBLE_RATE * 100)}% or more counts as visible. &quot;Cited&quot; = runs that link to your site. Hover a result to read the latest answer. Score = how well your page answers the prompt (0-100).
          </p>
        </div>
      )}
    </Card>
  );
}
