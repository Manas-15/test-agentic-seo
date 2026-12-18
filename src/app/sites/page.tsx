import Link from "next/link";
import { inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { siteAccess } from "@/lib/members";
import { isPageUrl } from "@/lib/agents/content-context";
import { AddSiteDialog } from "@/components/add-site-dialog";
import { AppShell } from "@/components/app-shell";
import { accountNav } from "@/components/app-nav";
import { UserFooter } from "@/components/user-footer";
import { SiteIcon } from "@/components/site-icon";
import { SiteSwitcher } from "@/components/site-switcher";
import { getSiteColor } from "@/lib/site-color";
import { latestResearchRuns, researchStatus } from "@/lib/research-status";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Your sites" };

export default async function SitesPage() {
  const user = await requireUser();
  const db = await getDb();
  const siteRows = await db
    .select({
      id: schema.sites.id,
      name: schema.sites.name,
      siteUrl: schema.sites.siteUrl,
      cmsType: schema.sites.cmsType,
      lastResearchAt: schema.sites.lastResearchAt,
    })
    .from(schema.sites)
    .where(siteAccess(user.id))
    .orderBy(schema.sites.createdAt);

  // Ticket counts per site and status, in one grouped query (same statuses the board uses).
  const OPEN_STATUSES = ["todo", "writing", "qa", "rewrite", "ready", "needs_human"];
  const counts = new Map<string, { open: number; published: number }>();
  if (siteRows.length > 0) {
    const grouped = await db
      .select({ siteId: schema.tickets.siteId, status: schema.tickets.status, targetUrl: schema.tickets.targetUrl })
      .from(schema.tickets)
      .where(inArray(schema.tickets.siteId, siteRows.map((r) => r.id)));
    for (const g of grouped) {
      const c = counts.get(g.siteId) ?? { open: 0, published: 0 };
      // Page tickets (not /blog/ addresses) are hidden on the board, so they are not counted as open here either.
      if (OPEN_STATUSES.includes(g.status) && !isPageUrl(g.targetUrl)) c.open += 1;
      if (g.status === "published") c.published += 1;
      counts.set(g.siteId, c);
    }
  }
  const sites = siteRows.map((r) => ({ ...r, open: counts.get(r.id)?.open ?? 0, published: counts.get(r.id)?.published ?? 0 }));

  const runs = await latestResearchRuns(db, sites.map((s) => s.id));

  // Each site's color comes from its logo (favicon); sites without a readable logo fall back to a color from the name.
  const colors = await Promise.all(sites.map((s) => getSiteColor(new URL(s.siteUrl).hostname.replace(/^www\./, ""))));

  return (
    <AppShell
      groups={accountNav()}
      header={<SiteSwitcher sites={sites.map((s) => ({ id: s.id, name: s.name, host: new URL(s.siteUrl).hostname.replace(/^www\./, "") }))} />}
      title="Your sites"
      footer={<UserFooter name={user.name} email={user.email} />}
    >
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Your sites</h1>
            <p className="mt-1 text-sm text-muted-foreground">Each site has its own agents, tickets and settings.</p>
          </div>
          <AddSiteDialog />
        </div>

        <div>
          <div className="flex flex-wrap gap-4">
            {sites.length === 0 && (
              <Card className="w-full">
                <CardContent className="py-10 text-center text-sm text-muted-foreground">No sites yet. Add your first site to start the agents.</CardContent>
              </Card>
            )}
            {sites.map((s, i) => {
              const nameHue = [...s.name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 0);
              const logo = colors[i];
              const hue = logo?.h ?? nameHue;
              // Use the logo's own shade (kept readable) for the banner, with a slight hue shift for depth.
              const sat = logo ? Math.round(Math.min(Math.max(logo.s, 0.55), 0.9) * 100) : 85;
              const light = logo ? Math.round(Math.min(Math.max(logo.l, 0.45), 0.65) * 100) : 62;
              const host = new URL(s.siteUrl).hostname.replace(/^www\./, "");
              return (
                <Link key={s.id} href={`/sites/${s.id}`} className="group block w-full md:w-[calc((100%-2rem)/3)]">
                  <Card className="h-full overflow-hidden py-0 transition-shadow group-hover:shadow-md">
                    <div className="h-20" style={{ background: `linear-gradient(135deg, hsl(${hue} ${sat}% ${Math.min(light + 8, 75)}%), hsl(${(hue + 25) % 360} ${sat}% ${Math.max(light - 6, 35)}%))` }} />
                    <div className="-mt-7 px-5">
                      <SiteIcon host={host} name={s.name} hue={hue} />
                    </div>
                    <CardHeader className="pt-3">
                      <CardTitle className="truncate">{s.name}</CardTitle>
                      <CardDescription className="truncate">{host}</CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-wrap items-center gap-2 pb-5">
                      <Badge variant="secondary" className="tabular-nums">
                        {s.open} open
                      </Badge>
                      <Badge className="bg-emerald-50 text-emerald-700 tabular-nums">{s.published} published</Badge>
                      {(() => {
                        const r = researchStatus(s.lastResearchAt, runs.get(s.id));
                        return <span className={`ml-auto line-clamp-2 text-xs ${r.failed ? "text-red-600" : "text-muted-foreground"}`}>Keyword research {r.text}</span>;
                      })()}
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>

        </div>
      </div>
    </AppShell>
  );
}
