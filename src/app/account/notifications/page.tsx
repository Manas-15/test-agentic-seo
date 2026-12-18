import { LocalizeUtc } from "@/components/local-time";
import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { NOTIFICATION_KINDS, notificationPrefs } from "@/lib/notification-kinds";
import { AppShell } from "@/components/app-shell";
import { accountNav } from "@/components/app-nav";
import { UserFooter } from "@/components/user-footer";
import { ActionForm } from "@/components/forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { saveAccountNotificationsAction } from "./actions";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await requireUser();
  const db = await getDb();
  const [row] = await db.select({ notifications: schema.users.notifications }).from(schema.users).where(eq(schema.users.id, user.id)).limit(1);
  const prefs = notificationPrefs(row?.notifications);

  return (
    <AppShell groups={accountNav()} title="Notifications" footer={<UserFooter name={user.name} email={user.email} />}>
      <div className="mx-auto w-full space-y-6">
        {/* max-w-3xl */}
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Notifications</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Choose the emails you get about all of your sites. You get one summary at most every 30 minutes, not one email per problem.
          </p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Emails to you</CardTitle>
            <CardDescription>Turn off any kind you do not want. Admins always get every problem.</CardDescription>
          </CardHeader>
          <CardContent>
            <ActionForm action={saveAccountNotificationsAction} submitLabel="Save">
              <div className="grid gap-3 sm:grid-cols-2">
                {NOTIFICATION_KINDS.map((k) => (
                  <label key={k.id} className="flex items-start gap-2 text-sm">
                    <input type="checkbox" name={k.id} defaultChecked={prefs[k.id]} className="mt-0.5" />
                    <span>
                      {k.label}
                      <span className="block text-xs text-muted-foreground"><LocalizeUtc text={k.help} /></span>
                    </span>
                  </label>
                ))}
              </div>
            </ActionForm>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
