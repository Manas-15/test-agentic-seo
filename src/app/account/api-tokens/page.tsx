import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { accountNav, siteNav } from "@/components/app-nav";
import { SiteSwitcher } from "@/components/site-switcher";
import { AppShell } from "@/components/app-shell";
import { UserFooter } from "@/components/user-footer";
import { AgentsPanel } from "./agents-panel";

export const metadata: Metadata = { title: "Agents" };

export default async function AgentsPage() {
  const user = await requireUser();
  const db = await getDb();
  const mySites = await db
    .select({ id: schema.sites.id, name: schema.sites.name, siteUrl: schema.sites.siteUrl })
    .from(schema.sites)
    .where(eq(schema.sites.ownerId, user.id))
    .orderBy(schema.sites.createdAt);
  const hasSite = mySites.length > 0;
  const switcher = mySites.map((s) => ({ id: s.id, name: s.name, host: new URL(s.siteUrl).hostname.replace(/^www\./, "") }));

  return (
    <AppShell
      groups={hasSite ? siteNav(mySites[0].id, { openArticles: 0, failed: false }) : accountNav()}
      header={hasSite ? <SiteSwitcher sites={switcher} /> : undefined}
      title="Agents"
      settingsHref={hasSite ? `/sites/${mySites[0].id}/settings` : undefined}
      footer={<UserFooter name={user.name} email={user.email} helpHref={hasSite ? `/sites/${mySites[0].id}/help` : undefined} />}
    >
      <AgentsPanel userId={user.id} />
    </AppShell>
  );
}
