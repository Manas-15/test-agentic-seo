import Link from "next/link";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { AppShell } from "@/components/app-shell";
import { adminNav } from "@/components/app-nav";
import { UserFooter } from "@/components/user-footer";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { PROMPT_ENGINES, isVisible, promptLibrary } from "@/lib/prompt-library";
import type { Round } from "@/lib/prompt-rounds";
import { CardTable, EmptyRow, PageHeader, StatCard, day } from "../admin-ui";

export const metadata: Metadata = { title: "Prompt library" };

function pct(r?: Round) {
  if (!r || !r.runs) return <span className="text-muted-foreground">–</span>;
  return (
    <span className="whitespace-nowrap tabular-nums">
      {Math.round(r.rate * 100)}%{" "}
      <span className="text-xs text-muted-foreground">
        {r.visible}/{r.runs} runs
      </span>
    </span>
  );
}

export default async function PromptLibraryPage({ searchParams }: { searchParams: Promise<{ site?: string; q?: string }> }) {
  const user = await requireAdmin();
  const { site: siteFilter, q } = await searchParams;
  const db = await getDb();

  const sites = await db
    .select({ id: schema.sites.id, name: schema.sites.name, siteUrl: schema.sites.siteUrl, lastPromptsAt: schema.sites.lastPromptsAt })
    .from(schema.sites)
    .orderBy(schema.sites.name);
  const rows = await promptLibrary(db, siteFilter);
  const needle = (q ?? "").trim().toLowerCase();
  const shown = needle ? rows.filter((r) => r.prompt.prompt.toLowerCase().includes(needle)) : rows;

  // Per site: how many prompts, and in how many the site is visible in at least one engine.
  const allRows = siteFilter ? await promptLibrary(db) : rows;
  const perSite = new Map<string, { prompts: number; visible: number }>();
  for (const r of allRows) {
    const s = perSite.get(r.site.id) ?? { prompts: 0, visible: 0 };
    s.prompts += 1;
    if (PROMPT_ENGINES.some((e) => isVisible(r.rounds[e.id]))) s.visible += 1;
    perSite.set(r.site.id, s);
  }
  const totalVisible = [...perSite.values()].reduce((n, s) => n + s.visible, 0);
  const totalPrompts = [...perSite.values()].reduce((n, s) => n + s.prompts, 0);

  return (
    <AppShell groups={adminNav()} title="Prompt library" footer={<UserFooter name={user.name} email={user.email} admin />}>
      <div className="mx-auto w-full max-w-9xl space-y-6">
        <PageHeader
          title="Prompt library"
          description="Every prompt people use in AI assistants, across all tenant sites. Each row shows which site it belongs to and how the assistants answer it now."
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard title="Sites with prompts" value={String([...perSite.keys()].length)} />
          <StatCard title="Prompts tracked" value={String(totalPrompts)} />
          <StatCard title="Prompts where a site shows up" value={`${totalVisible} of ${totalPrompts}`} hint="Visible in at least one assistant (named or cited in half the runs or more)" />
        </div>

        <CardTable title="Sites" description="Click a site to filter the library to its prompts.">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Site</TableHead>
                <TableHead>URL</TableHead>
                <TableHead className="text-right">Prompts</TableHead>
                <TableHead className="text-right">Showing up</TableHead>
                <TableHead>Last prompt run</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sites.length === 0 ? (
                <EmptyRow colSpan={5} text="No sites yet." />
              ) : (
                sites.map((s) => {
                  const st = perSite.get(s.id);
                  return (
                    <TableRow key={s.id} className={siteFilter === s.id ? "bg-muted/50" : ""}>
                      <TableCell>
                        <Link href={`/admin/prompts?site=${s.id}`} className="font-medium hover:underline">
                          {s.name}
                        </Link>
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-xs text-muted-foreground">{s.siteUrl}</TableCell>
                      <TableCell className="text-right tabular-nums">{st?.prompts ?? 0}</TableCell>
                      <TableCell className="text-right tabular-nums">{st ? `${st.visible} of ${st.prompts}` : "–"}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs">{day(s.lastPromptsAt)}</TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardTable>

        <form className="flex flex-wrap items-end gap-2" action="/admin/prompts">
          {siteFilter && <input type="hidden" name="site" value={siteFilter} />}
          <Input name="q" defaultValue={q ?? ""} placeholder="Search prompts" className="max-w-sm" />
          <Button type="submit" variant="outline">
            Search
          </Button>
          {(siteFilter || needle) && (
            <Button asChild variant="ghost">
              <Link href="/admin/prompts">Clear filters</Link>
            </Button>
          )}
        </form>

        <CardTable
          title={siteFilter ? `Prompts for ${sites.find((s) => s.id === siteFilter)?.name ?? "this site"}` : "All prompts"}
          description={`${shown.length} prompt${shown.length === 1 ? "" : "s"}. Engine columns come from the engine list in lib/prompt-library.ts.`}
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Site</TableHead>
                <TableHead>Prompt</TableHead>
                <TableHead className="text-right">Demand</TableHead>
                {PROMPT_ENGINES.map((e) => (
                  <TableHead key={e.id}>{e.label}</TableHead>
                ))}
                <TableHead>Content</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.length === 0 ? (
                <EmptyRow colSpan={4 + PROMPT_ENGINES.length} text="No prompts match. Prompts appear after a site runs its AI prompt check." />
              ) : (
                shown.map((r) => {
                  return (
                    <TableRow key={r.prompt.id} className="align-top">
                      <TableCell className="whitespace-nowrap">
                        <Link href={`/admin/prompts?site=${r.site.id}`} className="text-sm hover:underline">
                          {r.site.name}
                        </Link>
                      </TableCell>
                      <TableCell className="max-w-md whitespace-normal">
                        <div className="font-medium">{r.prompt.prompt}</div>
                        <div className="text-xs text-muted-foreground">
                          {[r.prompt.topic, r.prompt.stage, r.prompt.keyword && `keyword: ${r.prompt.keyword}`, r.prompt.source === "manual" && "added by team"]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {r.prompt.demand != null ? r.prompt.demand.toLocaleString() : <span className="text-muted-foreground">–</span>}
                      </TableCell>
                      {PROMPT_ENGINES.map((e) => (
                        <TableCell key={e.id}>{pct(r.rounds[e.id])}</TableCell>
                      ))}
                      <TableCell className="max-w-xs whitespace-normal text-xs">
                        {r.prompt.action && (
                          <Badge variant="secondary">
                            {r.prompt.action}
                            {r.prompt.matchScore != null ? ` · ${r.prompt.matchScore}` : ""}
                          </Badge>
                        )}
                        {r.prompt.mappedUrl && <div className="mt-1 break-all">{r.prompt.mappedUrl}</div>}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardTable>
      </div>
    </AppShell>
  );
}
