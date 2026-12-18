import { and, count, desc, eq, gt, inArray, notInArray } from "drizzle-orm";
import { daysAgo } from "@/lib/time";
import { getDb, schema } from "@/db";
import { requireSite } from "@/lib/auth";
import { siteAccess } from "@/lib/members";
import { isPageUrl } from "@/lib/agents/content-context";
import { AppShell } from "@/components/app-shell";
import { siteNav } from "@/components/app-nav";
import { SiteSwitcher } from "@/components/site-switcher";
import { SectionTabs } from "@/components/section-tabs";
import { UserFooter } from "@/components/user-footer";
import { AppTour, TOUR_STEPS } from "@/components/app-tour";
import { RunningJobsBanner, SiteJobsProvider } from "@/components/site-jobs";
import { JOB_LABEL } from "@/lib/job-labels";
import { loadSiteProgress } from "@/lib/site-progress";
import { ProgressCard } from "@/components/progress-card";
import { ProgressDialog } from "@/components/progress-dialog";

export default async function SiteLayout({ children, params }: { children: React.ReactNode; params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site, user } = await requireSite(siteId);
  const db = await getDb();
  const running = await db
    .select({ id: schema.jobs.id, type: schema.jobs.type })
    .from(schema.jobs)
    .where(and(eq(schema.jobs.siteId, site.id), inArray(schema.jobs.status, ["queued", "running"])));

  // Sidebar extras: how many articles are open, and whether a job failed in the last 3 days.
  const [openArticles, failedJobs, mySites, recentJobs] = await Promise.all([
    // Same filter as the board: page tickets (not /blog/ addresses) are hidden there, so they are not counted here either.
    db
      .select({ targetUrl: schema.tickets.targetUrl })
      .from(schema.tickets)
      .where(and(eq(schema.tickets.siteId, site.id), notInArray(schema.tickets.status, ["published", "cancelled"])))
      .then((rows) => rows.filter((r) => !isPageUrl(r.targetUrl)).length),
    db
      .select({ n: count() })
      .from(schema.jobs)
      .where(and(eq(schema.jobs.siteId, site.id), eq(schema.jobs.status, "failed"), gt(schema.jobs.createdAt, daysAgo(3))))
      .then((r) => Number(r[0]?.n ?? 0)),
    db
      .select({ id: schema.sites.id, name: schema.sites.name, siteUrl: schema.sites.siteUrl })
      .from(schema.sites)
      .where(siteAccess(user.id))
      .orderBy(schema.sites.createdAt),
    db
      .select({ id: schema.jobs.id, type: schema.jobs.type, status: schema.jobs.status, payload: schema.jobs.payload })
      .from(schema.jobs)
      .where(eq(schema.jobs.siteId, site.id))
      .orderBy(desc(schema.jobs.createdAt))
      .limit(5),
  ]);
  const recentTicketIds = [...new Set(recentJobs.map((j) => j.payload?.ticketId).filter((x): x is string => typeof x === "string"))];
  const recentTickets = new Map(
    recentTicketIds.length
      ? (await db.select({ id: schema.tickets.id, number: schema.tickets.number, title: schema.tickets.title }).from(schema.tickets).where(inArray(schema.tickets.id, recentTicketIds))).map((t) => [t.id, `#${t.number} ${t.title}`] as const)
      : [],
  );
  const host = (u: string) => u.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "");
  const switcher = mySites.map((s) => ({ id: s.id, name: s.name, host: host(s.siteUrl) }));
  const progress = await loadSiteProgress(site.id);

  return (
    <AppShell
      groups={siteNav(site.id, { openArticles, failed: failedJobs > 0 })}
      header={<SiteSwitcher current={{ id: site.id, name: site.name, host: host(site.siteUrl) }} sites={switcher} />}
      title={`${site.name} · ${site.siteUrl.replace(/^https?:\/\//, "")}`}
      settingsHref={`/sites/${site.id}/settings`}
      footer={<UserFooter name={user.name} email={user.email} helpHref={`/sites/${site.id}/help`} />}
      headerExtras={
        progress && (
          <ProgressDialog siteId={site.id} badges={progress.progress.badges.map((b) => ({ id: b.id, name: b.name, earned: b.earned }))}>
            <ProgressCard badges={progress.progress.badges} earnedCount={progress.progress.earnedCount} level={progress.progress.level} streak={progress.progress.streak} />
          </ProgressDialog>
        )
      }
      recents={recentJobs.map((j) => ({ href: `/sites/${site.id}/activity?job=${j.id}&view=job`, label: JOB_LABEL[j.type], detail: typeof j.payload?.ticketId === "string" ? recentTickets.get(j.payload.ticketId) : undefined, status: j.status }))}
    >
      <SiteJobsProvider jobs={running.map((j) => ({ id: j.id, label: JOB_LABEL[j.type] }))}>
        <RunningJobsBanner />
        <SectionTabs siteId={site.id} />
        {children}
        <AppTour siteId={site.id} steps={TOUR_STEPS} />
      </SiteJobsProvider>
    </AppShell>
  );
}
